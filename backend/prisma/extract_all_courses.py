import json
import re
import zipfile
import xml.etree.ElementTree as ET
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parents[2] / "fresh course exam"
OUT_DIR = Path(__file__).resolve().parent
NS = {"w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main"}


def slugify(s: str) -> str:
    return re.sub(r"(^-|-$)", "", re.sub(r"[^a-z0-9]+", "-", s.lower()))


def read_elements(docx_path: Path):
    with zipfile.ZipFile(docx_path) as z:
        tree = ET.fromstring(z.read("word/document.xml"))
    body = tree.find("w:body", NS)
    items = []
    for child in body:
        tag = child.tag.split("}")[-1]
        if tag == "p":
            pPr = child.find("./w:pPr/w:pStyle", NS)
            pPr_full = child.find("./w:pPr", NS)
            st = pPr.attrib.get("{http://schemas.openxmlformats.org/wordprocessingml/2006/main}val", "") if pPr is not None else ""
            is_list = bool(pPr_full is not None and (pPr_full.find("./w:numPr", NS) is not None or "List" in st))
            txt = "".join(t.text for t in child.findall(".//w:t", NS) if t.text).strip()
            if txt:
                items.append(("P", st, is_list, txt))
        elif tag == "tbl":
            rows = []
            for tr in child.findall("./w:tr", NS):
                row = []
                for tc in tr.findall("./w:tc", NS):
                    ps = ["".join(t.text for t in p.findall(".//w:t", NS) if t.text).strip() for p in tc.findall(".//w:p", NS)]
                    row.append("\n".join(x for x in ps if x))
                rows.append(row)
            if rows:
                items.append(("TBL", "", False, {"rows": rows, "markdown": tbl_to_markdown(rows)}))
    return items


def tbl_to_markdown(rows):
    if not rows:
        return ""
    ncols = max(len(r) for r in rows)
    norm = [r + [""] * (ncols - len(r)) for r in rows]
    lines = [
        "| " + " | ".join(c.replace("\n", " ").replace("|", "\\|") for c in norm[0]) + " |",
        "| " + " | ".join(["---"] * ncols) + " |",
    ]
    for r in norm[1:]:
        lines.append("| " + " | ".join(c.replace("\n", " ").replace("|", "\\|") for c in r) + " |")
    return "\n".join(lines)


# =============================================================================
# 1. REVISION NOTES EXTRACTOR
# =============================================================================

def classify_revision_block(txt: str, is_list: bool):
    if (txt.startswith(r"\[") and txt.endswith(r"\]")) or (txt.startswith("$$") and txt.endswith("$$")):
        return {"type": "formula", "content": txt}
    low = txt.lower()
    if re.match(r"^(definition|meaning)\s*:", low):
        label, rest = txt.split(":", 1)
        return {"type": "definition", "label": label.strip(), "content": rest.strip()}
    if re.match(r"^(example|examples|scenario|for example)\s*:", low):
        label, rest = txt.split(":", 1)
        return {"type": "example", "label": label.strip(), "content": rest.strip()}
    if re.match(
        r"^(important\s+distinction|why\s+this\s+matters|why\s+it\s+matters|key\s+relationship|important\s+note|important\s+examination\s+principle|interpret\s+the\s+equations?)\s*:",
        low,
    ):
        label, rest = txt.split(":", 1)
        return {"type": "callout", "variant": "important", "label": label.strip(), "content": rest.strip()}
    if is_list:
        return {"type": "list_item", "content": txt}
    return {"type": "paragraph", "content": txt}


def collapse_list_items(blocks):
    out = []
    buf = []
    for b in blocks:
        if b["type"] == "list_item":
            buf.append(b["content"])
        else:
            if buf:
                out.append({"type": "list", "items": buf})
                buf = []
            out.append(b)
    if buf:
        out.append({"type": "list", "items": buf})
    return out


def parse_revision_doc(course_code: str, rel_path: str):
    items = read_elements(BASE_DIR / rel_path)
    notes = []
    cur_ch_num = None
    cur_ch_title = None
    cur_note = None
    skip_toc = False

    def flush_note():
        nonlocal cur_note
        if cur_note and cur_note["blocks"]:
            cur_note["blocks"] = collapse_list_items(cur_note["blocks"])
            words = sum(
                len(str(b.get("content", "") or " ".join(b.get("items", [])) or "").split())
                for b in cur_note["blocks"]
            )
            cur_note["readingMinutes"] = max(1, round(words / 150))
            notes.append(cur_note)
        cur_note = None

    def start_note(title: str, note_type: str, ch_num=None, ch_title=None):
        flush_note()
        nonlocal cur_note
        slug_base = f"ch{ch_num}-{slugify(title)}" if ch_num is not None else f"course-{slugify(title)}"
        existing = {n["slug"] for n in notes}
        slug = slug_base
        idx = 2
        while slug in existing:
            slug = f"{slug_base}-{idx}"
            idx += 1
        cur_note = {
            "courseCode": course_code,
            "chapterNumber": ch_num,
            "chapterTitle": ch_title,
            "noteType": note_type,
            "title": title,
            "slug": slug,
            "blocks": [],
        }

    for kind, st, is_list, val in items:
        if kind == "TBL":
            if skip_toc or cur_note is None:
                continue
            rows = val["rows"]
            headers = rows[0] if rows else []
            body_rows = rows[1:] if len(rows) > 1 else []
            cur_note["blocks"].append({"type": "table", "headers": headers, "rows": body_rows})
            continue

        txt = val
        if course_code == "ECON-101" and txt.startswith("A. Available chapters and topic outline"):
            skip_toc = True
            continue
        if course_code == "ECON-101" and re.match(r"^[BDF]\.\s+Chapter\s+(\d+)", txt):
            skip_toc = False

        m_ch = re.match(r"^(?:[A-Z]\.\s+)?(?:CHAPTER|Chapter)\s+(\d+)\s*[—:\-–]\s*(.+)$", txt)
        if m_ch and st in ("2", "Heading1", "Heading2", ""):
            cur_ch_num = int(m_ch.group(1))
            cur_ch_title = m_ch.group(2).strip()
            start_note(f"Chapter {cur_ch_num} Overview & Learning Objectives", "CHAPTER_OVERVIEW", cur_ch_num, cur_ch_title)
            continue

        if st in ("2", "Heading1") and re.match(
            r"^(Cross-Chapter|CROSS-CHAPTER|Combined Revision|FINAL MASTER REVISION|Final Master Revision|H\.\s+Overall course connections)",
            txt,
        ):
            cur_ch_num = None
            cur_ch_title = None
            start_note(re.sub(r"^[A-Z]\.\s+", "", txt).strip(), "COURSE_SYNTHESIS", None, None)
            continue

        is_chapter_synthesis = re.match(
            r"^(?:[C-H]\.\s+(?:Chapter\s+\d+\s*[—\-–]\s*)?(?:Relationships Between Concepts|Relationships between concepts|Important Comparisons|Important comparisons|Real-Life Applications|Real-life applications|Common Misconceptions|Key Points to Remember|Final Quick Revision))",
            txt,
            re.IGNORECASE,
        )

        if cur_ch_num is not None and st in ("3", "4") and is_chapter_synthesis:
            clean_title = re.sub(r"^[A-Z]\.\s+", "", txt).strip()
            start_note(f"Ch. {cur_ch_num} — {clean_title}", "CHAPTER_SYNTHESIS", cur_ch_num, cur_ch_title)
            continue

        if cur_ch_num is not None and (
            (st == "3" and re.match(r"^Topic\s+\d", txt))
            or (
                course_code != "ECON-101"
                and st == "4"
                and (re.match(r"^Topic\s+\d", txt) or re.match(r"^\d+\.\s+[A-Z]", txt) or re.match(r"^\d+\.\d+(?:\.\d+)?\.?\s+[A-Z]", txt))
            )
        ):
            if cur_note and cur_note["noteType"] in ("COURSE_SYNTHESIS", "CHAPTER_SYNTHESIS") and not re.match(r"^Topic\s+\d", txt):
                cur_note["blocks"].append({"type": "subheading", "content": txt})
                continue
            if re.match(r"^\d+\.\d+\.\d+\.", txt) and cur_note and cur_note["noteType"] == "TOPIC_NOTE":
                cur_note["blocks"].append({"type": "subheading", "content": txt})
                continue
            start_note(txt.strip(), "TOPIC_NOTE", cur_ch_num, cur_ch_title)
            continue

        if skip_toc or cur_note is None:
            continue

        if st in ("3", "4", "5", "Heading2", "Heading3") or txt in (
            "Important comparisons",
            "Common misconceptions",
            "Real-life application",
            "Key points to remember",
            "Comparison",
        ):
            cur_note["blocks"].append({"type": "subheading", "content": txt})
        else:
            cur_note["blocks"].append(classify_revision_block(txt, is_list))

    flush_note()
    return notes


# =============================================================================
# 2. QUESTION BANK EXTRACTOR
# =============================================================================

def split_inline_options(text: str):
    parts = re.split(r"(?:^|(?<=[\s.?!)\]]))\s*(?=[A-D]\.\s+)", text.strip())
    opts = {}
    for part in parts:
        part = part.strip()
        m = re.match(r"^([A-D])\.\s+(.*)$", part, re.DOTALL)
        if m:
            opts[m.group(1)] = m.group(2).strip()
    if len(opts) < 4:
        chunks = re.split(r"(?:^|(?<=[.?!)\]\w”’'\"%\d]))\s*(?=[B-D]\.\s+)", text.strip())
        if len(chunks) >= 2:
            opts2 = {}
            for ch in chunks:
                ch = ch.strip()
                m = re.match(r"^([A-D])\.\s+(.*)$", ch, re.DOTALL)
                if m:
                    opts2[m.group(1)] = m.group(2).strip()
            if len(opts2) > len(opts):
                opts = opts2
    return opts


def infer_cognitive(text: str, explicit=None):
    if explicit:
        low = explicit.lower()
        for k in ("UNDERSTANDING", "APPLICATION", "ANALYSIS", "COMPARISON", "EVALUATION", "INTEGRATION"):
            if k.lower() in low:
                return k
    low = text.lower()
    if "integrat" in low:
        return "INTEGRATION"
    if "evaluat" in low or "justify" in low or "most defensible" in low or "recommend" in low:
        return "EVALUATION"
    if "compar" in low or "versus" in low or "distinguish" in low or "differentiate" in low or "difference" in low:
        return "COMPARISON"
    if "analy" in low or "why " in low or "cause" in low or "failure" in low or "relationship" in low:
        return "ANALYSIS"
    if "apply" in low or "scenario" in low or "situation" in low or "calculat" in low:
        return "APPLICATION"
    return "UNDERSTANDING"


def is_meta_table(tbl_dict):
    rows = tbl_dict["rows"]
    if not rows:
        return False
    h0 = " ".join(rows[0]).lower()
    return any(
        k in h0
        for k in (
            "assessment point",
            "expected point",
            "question type",
            "assessment type",
            "chapter connection",
            "examination",
            "section",
            "total mcqs",
            "topics covered",
        )
    )


def is_rubric_table(tbl_dict):
    rows = tbl_dict["rows"]
    if not rows:
        return False
    h0 = " ".join(rows[0]).lower()
    return "expected point" in h0 or "assessment point" in h0


def extract_concepts(line: str):
    cleaned = re.sub(
        r"^(?:Concepts tested|Concepts involved|Concepts connected|Concepts and connections|Concepts|Related concepts|Related topics)\s*:\s*",
        "",
        line,
        flags=re.I,
    ).strip()
    parts = [p.strip(" .;:") for p in re.split(r"[;,]", cleaned) if p.strip(" .;:")]
    return [p for p in parts if len(p) <= 120][:12]


def parse_chapter_nums_from_conn(text: str):
    nums = [int(x) for x in re.findall(r"Chapter\s+(\d+)", text, flags=re.I)]
    return sorted(set(nums))


def parse_question_block(block_items, *, q_num, q_title, q_type, course_code, ch_num, topic, is_integrated, is_cross, rel_path):
    prompt_parts = []
    raw_option_lines = []
    answer_line = None
    correction_line = None
    explanation_parts = []
    distractor_lines = []
    model_answer_parts = []
    essential_points = []
    rubric_parts = []
    concepts = []
    conn_texts = []
    marks = 1 if q_type in ("MCQ", "TRUE_FALSE") else 5

    mode = "prompt"
    if q_type == "TF":
        q_type = "TRUE_FALSE"
    elif q_type == "SA":
        q_type = "SHORT_ANSWER"

    for kind, st, _is_list, val in block_items:
        if kind == "TBL":
            if is_rubric_table(val):
                for r in val["rows"][1:]:
                    if len(r) >= 2:
                        essential_points.append(f"{r[0]} ({r[1]} marks)" if r[1].isdigit() else " — ".join(r))
                        rubric_parts.append(" — ".join(r))
            elif not is_meta_table(val):
                md = val["markdown"]
                if mode == "prompt":
                    prompt_parts.append(md)
                elif mode in ("model_answer", "explanation"):
                    model_answer_parts.append(md)
            continue

        txt = val
        low = txt.lower()

        if re.match(
            r"^(?:concepts tested|concepts involved|concepts connected|concepts and connections|concepts|related concepts|related topics)\s*:",
            low,
        ):
            if "connections:" in low:
                c1, c2 = re.split(r"Connections\s*:", txt, maxsplit=1, flags=re.I)
                concepts.extend(extract_concepts(c1))
                conn_texts.append(c2.strip())
            else:
                concepts.extend(extract_concepts(txt))
            continue
        if re.match(r"^(?:chapter connections|exact connections|exact chapter connections|connections)\s*:", low):
            conn_texts.append(txt)
            mode = "connections"
            continue
        if mode == "connections" and re.match(r"^Chapter\s+\d+", txt):
            conn_texts.append(txt)
            continue

        m_marks = re.match(r"^Suggested marks?\s*[:\-–]?\s*(\d+)", txt, re.I)
        if m_marks:
            marks = int(m_marks.group(1))
            continue

        if q_type == "MCQ":
            if re.match(r"^(?:Correct\s+)?Answer\s*:\s*[A-D]\b", txt, re.I):
                answer_line = txt
                mode = "post_answer"
                continue
            if re.match(r"^Explanation(?:\s+and\s+reasoning)?\s*:", txt, re.I):
                explanation_parts.append(re.sub(r"^Explanation(?:\s+and\s+reasoning)?\s*:\s*", "", txt, flags=re.I).strip())
                mode = "explanation"
                continue
            if re.match(r"^Why the other options are incorrect\s*:", txt, re.I):
                mode = "distractors"
                continue
            if re.match(r"^(?:Why\s+)?[A-D]\s*(?::|is\s+(?:correct|incorrect)\s*:?|reverses|confuses|concerns|ignores|adds|contradicts|means|assumes)", txt) or (
                mode in ("explanation", "distractors", "post_answer")
                and re.match(
                    r"^[A-D](?:\s+and\s+[A-D])?\s+(?:is|are|was|were|describes|focuses|concerns|reverses|contradicts|confuses|ignores|fails|refers|limits|reduces|overstates|misstates|misses|cannot|does|do)\b",
                    txt,
                )
            ):
                distractor_lines.append(txt)
                mode = "distractors"
                continue
            if mode == "prompt" and re.match(r"^[A-D]\.\s+", txt):
                raw_option_lines.append(txt)
                mode = "options"
                continue
            if mode == "options" and not answer_line:
                raw_option_lines.append(txt)
                continue
            if mode == "explanation":
                explanation_parts.append(txt)
            elif mode == "distractors":
                distractor_lines.append(txt)
            else:
                prompt_parts.append(txt)

        elif q_type == "TRUE_FALSE":
            if re.match(r"^(?:Answer\s*:\s*)?(?:True|False)\.?$", txt, re.I):
                answer_line = txt
                mode = "post_answer"
                continue
            if re.match(r"^(?:Corrected\s+statement|Correction)\s*:", txt, re.I):
                correction_line = re.sub(r"^(?:Corrected\s+statement|Correction)\s*:\s*", "", txt, flags=re.I).strip()
                continue
            if re.match(r"^Explanation(?:\s+and\s+reasoning)?\s*:", txt, re.I):
                explanation_parts.append(re.sub(r"^Explanation(?:\s+and\s+reasoning)?\s*:\s*", "", txt, flags=re.I).strip())
                mode = "explanation"
                continue
            if mode == "prompt":
                prompt_parts.append(txt)
            else:
                explanation_parts.append(txt)

        elif q_type == "SHORT_ANSWER":
            if re.match(r"^(?:Expected answer|Suggested answer|Model answer)\s*:?$", txt, re.I):
                mode = "model_answer"
                continue
            if re.match(r"^(?:Expected answer|Suggested answer|Model answer)\s*:", txt, re.I):
                model_answer_parts.append(re.sub(r"^(?:Expected answer|Suggested answer|Model answer)\s*:\s*", "", txt, flags=re.I).strip())
                mode = "model_answer"
                continue
            if re.match(r"^(?:Explanation|Reasoning)\s*:", txt, re.I):
                explanation_parts.append(re.sub(r"^(?:Explanation|Reasoning)\s*:\s*", "", txt, flags=re.I).strip())
                mode = "explanation"
                continue
            if re.match(r"^(?:Essential points|Essential marking points|Key marking points)\s*:?$", txt, re.I):
                mode = "essential"
                continue
            if re.match(r"^(?:Suggested marking guide|Marking guide)\s*(?:\((\d+)\s*marks?\))?\s*:?$", txt, re.I):
                mg = re.search(r"(\d+)\s*marks?", txt, re.I)
                if mg:
                    marks = int(mg.group(1))
                mode = "rubric"
                continue
            if mode == "prompt":
                prompt_parts.append(txt)
            elif mode == "model_answer":
                model_answer_parts.append(txt)
            elif mode == "explanation":
                explanation_parts.append(txt)
            elif mode == "essential":
                essential_points.append(txt)
            elif mode == "rubric":
                rubric_parts.append(txt)

    prompt = "\n\n".join(p for p in prompt_parts if p).strip()
    if not prompt and q_title:
        prompt = q_title
    if not prompt:
        return None

    if q_title and re.search(r"\((\d+)\s*marks?\)", q_title, re.I):
        marks = int(re.search(r"\((\d+)\s*marks?\)", q_title, re.I).group(1))

    explanation = "\n\n".join(e for e in explanation_parts if e).strip()
    conn_raw = "; ".join(conn_texts).strip() or None
    connected_chs = parse_chapter_nums_from_conn(conn_raw or "") if conn_raw else ([ch_num] if ch_num else [])
    if is_cross and len(connected_chs) >= 1 and ch_num and ch_num not in connected_chs:
        primary_ch = connected_chs[0]
    else:
        primary_ch = connected_chs[0] if (is_cross and connected_chs) else ch_num

    base = {
        "courseCode": course_code,
        "chapterNumber": primary_ch,
        "connectedChapters": connected_chs if connected_chs else ([primary_ch] if primary_ch else []),
        "lesson": topic,
        "questionNumberRef": q_num,
        "title": q_title,
        "prompt": prompt,
        "questionType": q_type,
        "difficulty": "ADVANCED" if is_cross else ("HARD" if is_integrated else "MEDIUM"),
        "cognitiveLevel": infer_cognitive(f"{q_title or ''} {prompt}", "INTEGRATION" if (is_integrated or is_cross) else None),
        "marks": marks,
        "concepts": list(dict.fromkeys(concepts)),
        "chapterConnectionsRaw": conn_raw,
        "isIntegrated": bool(is_integrated or is_cross),
        "isCrossChapter": bool(is_cross),
        "sourceRef": f"{Path(rel_path).name} — {'Cross-Chapter' if is_cross else f'Ch.{primary_ch}'} {q_type} Q{q_num}",
    }

    if q_type == "MCQ":
        opts_dict = split_inline_options("\n".join(raw_option_lines))
        m_ans = re.search(r"\b([A-D])\b", answer_line or "")
        correct_lbl = m_ans.group(1) if m_ans else None
        if len(opts_dict) < 2 or not correct_lbl:
            return None
        dmap = {}
        for dl in distractor_lines:
            md = re.match(r"^(?:Why\s+)?([A-D])\s*(?::|is\s+(?:correct|incorrect)\s*:?|(?=\s))", dl, re.I)
            if md:
                dmap[md.group(1)] = dl
            else:
                ma = re.match(r"^([A-D])\s+and\s+([A-D])\s+", dl)
                if ma:
                    dmap[ma.group(1)] = dl
                    dmap[ma.group(2)] = dl
        base["options"] = [
            {
                "label": lbl,
                "text": opts_dict[lbl],
                "isCorrect": lbl == correct_lbl,
                "distractorExplanation": None if lbl == correct_lbl else dmap.get(lbl),
            }
            for lbl in ("A", "B", "C", "D")
            if lbl in opts_dict
        ]
        base["explanation"] = explanation or next((v for v in dmap.values() if v), "See correct option above.")
        return base

    if q_type == "TRUE_FALSE":
        if not answer_line:
            return None
        cbool = "true" in answer_line.lower()
        base["correctBool"] = cbool
        base["correctedStatement"] = correction_line
        base["explanation"] = explanation or correction_line or f"Statement is {'True' if cbool else 'False'}."
        return base

    if q_type == "SHORT_ANSWER":
        ma = "\n\n".join(model_answer_parts).strip()
        if not ma and not explanation:
            return None
        base["modelAnswer"] = ma or explanation
        base["essentialPoints"] = essential_points or None
        base["markingRubric"] = "\n".join(rubric_parts).strip() or None
        base["explanation"] = explanation or ma
        return base

    return None


def parse_standard_exam_doc(course_code: str, rel_path: str, is_integrated_doc=False, is_cross_doc=False):
    items = read_elements(BASE_DIR / rel_path)
    questions = []
    warnings = []
    cur_ch_num = 4 if is_cross_doc else None
    cur_topic = "General Concepts"
    cur_section = None
    skip_until_part_b = False
    n = len(items)
    i = 0

    def is_chapter_header(st, txt):
        if is_cross_doc:
            return None
        # Case-insensitive to handle 'chapter 6:' and typo 'ChaPTER 5 —'
        m = re.match(
            r"^(?:Economics\s*[–\-—]\s*)?chapter\s+(\d+)\s*(?:[—:\-–]|inter-topic)\s*(.+)$",
            txt,
            re.I,
        )
        if m and st in ("2", "3", "Heading1", "8", ""):
            # Ensure we don't accidentally match 'Chapter 4, Topics...' explanation lines
            if not re.search(r"Topics?\s+\d|Sections?\s+\d|is complete", txt, re.I):
                return int(m.group(1)), m.group(2).strip()
        # Special case: Economics Individual Ch 6 starts at "Complete chapter bank" before Topic 1: Macroeconomics
        if course_code == "ECON-101" and not is_integrated_doc and txt == "Complete chapter bank":
            return 6, "Fundamental Concepts of Macroeconomics"
        return None

    def is_section_header(st, txt):
        low = txt.lower()
        if re.match(r"^\d+\.\s+", txt) or "questions total" in low:
            return None
        if st not in ("2", "3", "4", "9", "") and not re.match(r"^(?:Part|Section|[ABC]\.)", txt):
            return None
        if any(k in low for k in ("multiple-choice", "multiple choice", "mcqs")) and re.match(r"^(?:part|section|[a-c]\.)\s*", low):
            return "MCQ"
        if "true/false" in low and re.match(r"^(?:part|section|[a-c]\.|true/false)", low):
            return "TRUE_FALSE"
        if ("short-answer" in low or "short answer" in low) and re.match(r"^(?:part|section|[a-c]\.)", low):
            return "SHORT_ANSWER"
        return None

    def is_topic_header(st, txt):
        if st not in ("2", "3", "4", "9", ""):
            return None
        if re.match(r"^(?:Topic\s+\d+|Section\s+\d+\.\d+|Integration\s+\d+)\s*[:—\-–]", txt):
            return txt.strip()
        if st == "4" and not re.match(r"^(?:Part|Section|Question|\d+\.|A\.\s+Multiple|B\.\s+True|C\.\s+Short)", txt):
            if re.match(r"^[A-E]\.\s+[A-Z][a-z]+", txt) and len(txt) < 90 and "incorrect" not in txt.lower():
                return txt.strip()
            if cur_ch_num == 7 and len(txt) < 60 and not txt.endswith("?") and not txt.endswith(".") and "is incorrect" not in txt.lower():
                return txt.strip()
        return None

    def expected_answer_soon(idx):
        for k in range(idx + 1, min(idx + 6, n)):
            if items[k][0] == "P":
                v = items[k][3]
                if re.match(r"^(?:Expected answer|Suggested answer|Model answer|Question:)\s*:?", v, re.I):
                    return True
                if re.match(r"^(?:Part|Section|Chapter|Related|Concepts|Suggested marks?)\s+", v, re.I):
                    return False
        return False

    def question_start_match(idx, inside_sa_block=False):
        kind, st, _il, txt = items[idx]
        if kind != "P":
            return None
        if st in ("2", "3") and not re.match(r"^(?:Question\s+\d+|\d+\.\s+)", txt):
            return None
        m1 = re.match(r"^Question\s+(\d+)\s*(?:[—\-–:]\s*(.+))?$", txt)
        if m1 and st in ("4", "8", "9", "7", ""):
            t = (m1.group(2) or "").strip() or None
            return (int(m1.group(1)), t, None)
        m2 = re.match(r"^Question\s+(\d+)\.\s+(.+)$", txt)
        if m2:
            return (int(m2.group(1)), None, m2.group(2).strip())
        m3 = re.match(r"^(\d+)\.$", txt)
        if m3 and st == "4":
            return (int(m3.group(1)), None, None)
        m4 = re.match(r"^(\d+)\.\s+(.+)$", txt)
        if m4:
            qnum = int(m4.group(1))
            body = m4.group(2).strip()
            # Guard against numbered bullet points inside SA Expected Answer / Marking guide
            if inside_sa_block and st not in ("3", "4") and not expected_answer_soon(idx):
                return None
            if st == "4" or (
                len(body) < 85
                and not body.endswith("?")
                and not body.endswith(".")
                and not re.match(r"^[A-D]\.", body)
                and cur_section in ("MCQ", "SHORT_ANSWER")
                and "marks" not in body.lower()
            ):
                return (qnum, body, None)
            if cur_section in ("MCQ", "TRUE_FALSE", "SHORT_ANSWER"):
                return (qnum, None, body)
        return None

    def is_boundary(idx, cur_sec):
        kind, st, _il, val = items[idx]
        if kind != "P":
            return False
        if is_chapter_header(st, val) or is_section_header(st, val) or is_topic_header(st, val):
            return True
        if question_start_match(idx, inside_sa_block=(cur_sec == "SHORT_ANSWER")):
            return True
        if re.match(r"^(?:Chapter \d+ is complete|Examination Coverage Report|3\. Cross-chapter coverage report|Topic structure)", val, re.I):
            return True
        return False

    while i < n:
        kind, st, _il, val = items[i]
        if kind != "P":
            i += 1
            continue

        if course_code == "PSYC-101" and is_integrated_doc and re.match(r"^Chapter\s+11:\s*Social Skills", val):
            cur_ch_num = 11
            skip_until_part_b = True
            i += 1
            continue
        if skip_until_part_b:
            if re.match(r"^Part\s+B\s*[—\-–]\s*Inter-Topic", val, re.I):
                skip_until_part_b = False
                cur_section = None
            else:
                i += 1
                continue

        ch = is_chapter_header(st, val)
        if ch:
            cur_ch_num, _ = ch
            cur_topic = f"Chapter {cur_ch_num}"
            cur_section = None
            i += 1
            continue

        sec = is_section_header(st, val)
        if sec:
            cur_section = sec
            i += 1
            continue

        top = is_topic_header(st, val)
        if top:
            cur_topic = top
            i += 1
            continue

        if re.match(r"^(?:3\.\s+Cross-chapter coverage report|Examination Coverage Report)$", val, re.I):
            break

        if cur_section and (cur_ch_num is not None or is_cross_doc):
            qm = question_start_match(i, inside_sa_block=False)
            if qm:
                q_num, q_title, first_prompt = qm
                block_items = []
                if first_prompt:
                    block_items.append(("P", st, False, first_prompt))
                j = i + 1
                sa_seen_answer = False
                sa_seen_tail = False
                while j < n:
                    if items[j][0] == "P" and re.match(r"^(?:Topic \d+ is complete|Chapter \d+ is complete|Important correction:)", items[j][3], re.I):
                        break
                    if cur_section == "SHORT_ANSWER" and items[j][0] == "P":
                        jv = items[j][3]
                        if re.match(r"^(?:Expected answer|Suggested answer|Model answer)\s*:", jv, re.I):
                            sa_seen_answer = True
                        elif re.match(r"^(?:Marking guide|Suggested marking|Key marking|Essential|Related|Concepts|Key concepts)", jv, re.I):
                            sa_seen_tail = True
                    # For SA, once we saw answer/tail, any numbered item is allowed to trigger boundary if expected_answer_soon (range 14) or sa_seen_tail
                    if cur_section == "SHORT_ANSWER":
                        k2, st2, _il2, v2 = items[j]
                        if k2 == "P" and (is_chapter_header(st2, v2) or is_section_header(st2, v2) or is_topic_header(st2, v2) or re.match(r"^(?:Chapter \d+ is complete|Examination Coverage Report|3\. Cross-chapter coverage report|Topic structure)", v2, re.I)):
                            break
                        if sa_seen_tail and question_start_match(j, inside_sa_block=False):
                            break
                        if sa_seen_answer and question_start_match(j, inside_sa_block=True):
                            break
                    elif is_boundary(j, cur_section):
                        break
                    block_items.append(items[j])
                    j += 1

                parsed_q = parse_question_block(
                    block_items,
                    q_num=q_num,
                    q_title=q_title,
                    q_type=cur_section,
                    course_code=course_code,
                    ch_num=cur_ch_num,
                    topic=cur_topic,
                    is_integrated=is_integrated_doc,
                    is_cross=is_cross_doc,
                    rel_path=rel_path,
                )
                if parsed_q:
                    questions.append(parsed_q)
                else:
                    warnings.append(f"{rel_path} Ch{cur_ch_num} {cur_section} Q{q_num}: failed parse")
                i = j
                continue

        i += 1

    return questions, warnings


def parse_geography():
    rel_path = r"Geography\Geography_Ethiopia_and_Horn_Conceptual_Question_Bank .docx"
    items = read_elements(BASE_DIR / rel_path)
    questions = []
    warnings = []
    cur_ch_num = None
    cur_section = None
    n = len(items)
    i = 0

    def is_geo_boundary(idx):
        k, st, _il, v = items[idx]
        if k != "P":
            return False
        if st == "Heading1" and re.match(r"^(?:Chapter\s+\d+|Final coverage report|Source note)", v):
            return True
        if st == "Heading2" and re.match(r"^(?:[A-C]\.\s+|Chapter coverage)", v):
            return True
        if re.match(r"^(?:MCQ|TF|SA)\s+\d+\.\s+", v):
            return True
        return False

    while i < n:
        k, st, _il, val = items[i]
        if k != "P":
            i += 1
            continue
        if st == "Heading1":
            m = re.match(r"^Chapter\s+(\d+)\s*[–\-—]\s*(.+)$", val)
            if m:
                cur_ch_num = int(m.group(1))
                cur_section = None
                i += 1
                continue
            if val.startswith("Final coverage report"):
                break
        if st == "Heading2":
            if val.startswith("A. Multiple-choice"):
                cur_section = "MCQ"
            elif val.startswith("B. True/False"):
                cur_section = "TRUE_FALSE"
            elif val.startswith("C. Short-answer"):
                cur_section = "SHORT_ANSWER"
            elif val.startswith("Chapter coverage"):
                cur_section = None
            i += 1
            continue

        mq = re.match(r"^(MCQ|TF|SA)\s+(\d+)\.\s+(.*)$", val)
        if mq and cur_ch_num and cur_section:
            qnum = int(mq.group(2))
            first_line = mq.group(3).strip()
            j = i + 1
            block = [first_line]
            while j < n and not is_geo_boundary(j):
                if items[j][0] == "P":
                    block.append(items[j][3])
                j += 1

            cog_match = re.match(r"^\[([^\]]+)\]\s*(.*)$", block[0])
            explicit_cog = cog_match.group(1) if cog_match else None
            if cog_match:
                block[0] = cog_match.group(2).strip()

            prompt_parts, opts, ans_lbl, cbool, corr_stmt = [], {}, None, None, None
            exp_parts, model_parts, ess_pts, rubric, dmap, concepts = [], [], [], [], {}, []
            topic_name = f"Chapter {cur_ch_num} Core Concepts"
            marks = 5 if cur_section == "SHORT_ANSWER" else 1
            mode = "prompt"

            for line in block:
                if line.startswith(("Concept tested:", "Related concepts:", "Related topics:")):
                    if "Related topic:" in line:
                        cpart, tpart = line.split("Related topic:", 1)
                        concepts.extend(extract_concepts(cpart))
                        topic_name = tpart.split(";")[-1].strip(" .") if ";" in tpart else tpart.strip(" .")
                    elif line.startswith("Related topics:"):
                        tlist = [x.strip(" .") for x in line.replace("Related topics:", "").split(";") if x.strip()]
                        if tlist:
                            topic_name = tlist[0]
                            concepts.extend(tlist)
                    else:
                        concepts.extend(extract_concepts(line))
                    continue

                if cur_section == "MCQ":
                    mo = re.match(r"^([A-D])\.\s+(.*)$", line)
                    if mo and mode in ("prompt", "options"):
                        opts[mo.group(1)] = mo.group(2).strip()
                        mode = "options"
                        continue
                    if line.startswith("Correct answer:"):
                        m = re.search(r"\b([A-D])\b", line)
                        ans_lbl = m.group(1) if m else None
                        mode = "post"
                        continue
                    if line.startswith("Explanation:"):
                        exp_parts.append(line.replace("Explanation:", "", 1).strip().lstrip("correct:").strip())
                        mode = "exp"
                        continue
                    if line.startswith("Why the other options are wrong:"):
                        mode = "dist"
                        continue
                    if mode == "dist":
                        md = re.match(r"^([A-D])\s+is\s+", line)
                        if md:
                            dmap[md.group(1)] = line
                        continue
                    if mode == "prompt":
                        prompt_parts.append(line)
                elif cur_section == "TRUE_FALSE":
                    if line.startswith("Answer:"):
                        cbool = "true" in line.lower()
                        mode = "post"
                        continue
                    if line.startswith("Corrected statement:"):
                        corr_stmt = line.replace("Corrected statement:", "", 1).strip()
                        continue
                    if line.startswith("Explanation:"):
                        exp_parts.append(line.replace("Explanation:", "", 1).strip())
                        continue
                    if mode == "prompt":
                        prompt_parts.append(re.sub(r"^Statement:\s*", "", line).strip())
                elif cur_section == "SHORT_ANSWER":
                    if line.startswith("Expected answer"):
                        mode = "model"
                        continue
                    if line.startswith("Essential points:"):
                        ess_pts.extend([x.strip(" .") for x in line.replace("Essential points:", "", 1).split(";") if x.strip()])
                        continue
                    if line.startswith("Suggested marking guide"):
                        mg = re.search(r"(\d+)\s*marks?", line, re.I)
                        if mg:
                            marks = int(mg.group(1))
                        mode = "rubric"
                        continue
                    if mode == "prompt":
                        prompt_parts.append(line)
                    elif mode == "model":
                        model_parts.append(line)
                    elif mode == "rubric":
                        rubric.append(line)

            qobj = {
                "courseCode": "GEOG-101",
                "chapterNumber": cur_ch_num,
                "connectedChapters": [cur_ch_num],
                "lesson": topic_name,
                "questionNumberRef": qnum,
                "title": None,
                "prompt": "\n\n".join(p for p in prompt_parts if p),
                "questionType": cur_section,
                "difficulty": "HARD" if cur_section == "SHORT_ANSWER" else "MEDIUM",
                "cognitiveLevel": infer_cognitive("\n".join(prompt_parts), explicit_cog),
                "marks": marks,
                "concepts": list(dict.fromkeys(concepts))[:10],
                "chapterConnectionsRaw": None,
                "isIntegrated": False,
                "isCrossChapter": False,
                "sourceRef": f"Geography_Question_Bank.docx — Ch.{cur_ch_num} {cur_section} Q{qnum}",
                "explanation": "\n\n".join(exp_parts).strip() or "\n\n".join(model_parts).strip(),
            }
            if cur_section == "MCQ" and len(opts) >= 2 and ans_lbl:
                qobj["options"] = [
                    {"label": l, "text": opts[l], "isCorrect": l == ans_lbl, "distractorExplanation": None if l == ans_lbl else dmap.get(l)}
                    for l in ("A", "B", "C", "D")
                    if l in opts
                ]
                questions.append(qobj)
            elif cur_section == "TRUE_FALSE" and cbool is not None:
                qobj["correctBool"] = cbool
                qobj["correctedStatement"] = corr_stmt
                questions.append(qobj)
            elif cur_section == "SHORT_ANSWER" and model_parts:
                qobj["modelAnswer"] = "\n\n".join(model_parts)
                qobj["essentialPoints"] = ess_pts or None
                qobj["markingRubric"] = "\n".join(rubric) or None
                questions.append(qobj)
            else:
                warnings.append(f"GEOG Ch{cur_ch_num} {cur_section} Q{qnum}: incomplete")
            i = j
            continue
        i += 1

    return questions, warnings


def normalize_topics_with_revision(questions, notes):
    """Map generic chapter-fallback question topics onto matching TOPIC_NOTE titles in the same chapter where available."""
    rev_topics = {}  # (courseCode, chNum) -> list of (title, keywords)
    for n in notes:
        if n["noteType"] == "TOPIC_NOTE" and n["chapterNumber"] is not None:
            words = set(re.findall(r"[a-z]{4,}", n["title"].lower()))
            rev_topics.setdefault((n["courseCode"], n["chapterNumber"]), []).append((n["title"], words))

    for q in questions:
        # Leave explicit individual topic names alone unless generic 'Chapter N' or cross/integrated
        cands = rev_topics.get((q["courseCode"], q["chapterNumber"]), [])
        if not cands:
            continue
        is_generic = bool(re.match(r"^(?:Chapter\s+\d+|General Concepts)$", q["lesson"]))
        if is_generic and not q["isCrossChapter"]:
            text_words = set(re.findall(r"[a-z]{4,}", (" ".join(q.get("concepts", [])) + " " + q["prompt"] + " " + (q.get("title") or "")).lower()))
            best_title, best_score = cands[0][0], 0
            for t_title, t_words in cands:
                score = len(t_words & text_words)
                if score > best_score:
                    best_score = score
                    best_title = t_title
            q["lesson"] = best_title


def main():
    rev_sources = [
        ("LOGIC-101", r"logic\Logic and Critical Thinking revesion summary chapter 3-5.docx"),
        ("EMTE-101", r"Introduction to Emerging\Chapter 4-7 summary note.docx"),
        ("ECON-101", r"Economics\ThinkPrep Conceptual Revision Notes ecomnomics from chapter 4-6.docx"),
        ("GEOG-101", r"Geography\Geography of Ethiopia and the Horn revesion note .docx"),
        ("PSYC-101", r"Pyschology\Psychology – Conceptual Revision Notes from chapter 3-7.docx"),
    ]
    all_notes = []
    for code, rel in rev_sources:
        all_notes.extend(parse_revision_doc(code, rel))

    q_jobs = [
        ("EMTE-101", r"Introduction to Emerging\Chapter 4-7 Individual topic exam.docx", False, False),
        ("EMTE-101", r"Introduction to Emerging\Chapter 4-7 Inter topic exam .docx", True, False),
        ("EMTE-101", r"Introduction to Emerging\chapter 4-7 inter chapter exam.docx", True, True),
        ("ECON-101", r"Economics\Chapter 3-6 individual topic exam.docx", False, False),
        ("ECON-101", r"Economics\Economics – Chapter 3-6 Inter  topic exam .docx", True, False),
        ("ECON-101", r"Economics\Cross chapter 4-7 .docx", True, True),
        ("PSYC-101", r"Pyschology\Chapter 3-11 individual topic exam.docx", False, False),
        ("PSYC-101", r"Pyschology\Chapter 3-11 inter topic exam.docx", True, False),
        ("PSYC-101", r"Pyschology\Cross chapter 4-10.docx", True, True),
    ]

    all_qs = []
    all_warnings = []
    report = {"courses": {}, "warnings": []}

    for code, rel, is_int, is_cross in q_jobs:
        qs, ws = parse_standard_exam_doc(code, rel, is_integrated_doc=is_int, is_cross_doc=is_cross)
        all_qs.extend(qs)
        all_warnings.extend(ws)
        by_type = {}
        for q in qs:
            by_type[q["questionType"]] = by_type.get(q["questionType"], 0) + 1
        print(f"{code:8s} | {Path(rel).name:55s} -> {len(qs):4d} Qs {by_type} | warn={len(ws)}")

    geo_qs, geo_ws = parse_geography()
    all_qs.extend(geo_qs)
    all_warnings.extend(geo_ws)
    g_types = {}
    for q in geo_qs:
        g_types[q["questionType"]] = g_types.get(q["questionType"], 0) + 1
    print(f"{'GEOG-101':8s} | {'Geography_Question_Bank.docx':55s} -> {len(geo_qs):4d} Qs {g_types} | warn={len(geo_ws)}")

    normalize_topics_with_revision(all_qs, all_notes)

    (OUT_DIR / "all_revision_notes.json").write_text(json.dumps(all_notes, indent=2, ensure_ascii=False), encoding="utf-8")
    (OUT_DIR / "all_course_questions.json").write_text(json.dumps(all_qs, indent=2, ensure_ascii=False), encoding="utf-8")

    # Summary by course
    for code in ("LOGIC-101", "EMTE-101", "ECON-101", "GEOG-101", "PSYC-101"):
        cqs = [q for q in all_qs if q["courseCode"] == code]
        cnotes = [n for n in all_notes if n["courseCode"] == code]
        report["courses"][code] = {
            "questionsExtracted": len(cqs),
            "byType": {t: sum(1 for q in cqs if q["questionType"] == t) for t in ("MCQ", "TRUE_FALSE", "SHORT_ANSWER")},
            "revisionNotesExtracted": len(cnotes),
        }
    report["warnings"] = all_warnings
    (OUT_DIR / "content_inventory.json").write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"\nDONE! Total New Questions: {len(all_qs)} | Total Revision Notes: {len(all_notes)} | Warnings: {len(all_warnings)}")
    for w in all_warnings:
        print("  WARN:", w)


if __name__ == "__main__":
    main()
