import json
import re
import zipfile
import xml.etree.ElementTree as ET
from pathlib import Path

DOCX_PATH = Path(__file__).resolve().parents[2] / "logic" / "logic .docx"
OUT_PATH = Path(__file__).resolve().parent / "logic_questions.json"


def load_paragraphs(docx_path: Path):
    with zipfile.ZipFile(docx_path) as z:
        tree = ET.fromstring(z.read("word/document.xml"))
    ns = {"w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main"}
    paras = []
    for p in tree.findall(".//w:p", ns):
        txt = "".join(t.text for t in p.findall(".//w:t", ns) if t.text).strip()
        if txt:
            paras.append(txt)
    return paras


def clean_merged_headers(paras):
    cleaned = []
    for p in paras:
        if p.startswith("Worked for 1m 8s"):
            p = p.replace("Worked for 1m 8s", "", 1).strip()
        if "10. Subjectivism versus cultural relativism.Chapter 5:" in p:
            a, b = p.split("Chapter 5:", 1)
            cleaned.append(a.strip())
            cleaned.append("Chapter 5: " + b.strip())
            continue
        if p.startswith("TotalChapter 5:"):
            cleaned.append("Total")
            cleaned.append(p.replace("Total", "", 1).strip())
            continue
        if "Total: 20 integrated MCQs.Cross-Chapter Conceptual Examination Questions" in p:
            a, b = p.split("Cross-Chapter", 1)
            cleaned.append(a.strip())
            cleaned.append("Cross-Chapter " + b.strip())
            continue
        cleaned.append(p)
    return cleaned


def infer_cognitive_level(title_or_prompt: str, default="UNDERSTANDING"):
    low = title_or_prompt.lower()
    if "integration" in low or "integrative" in low or "integrated" in low:
        return "INTEGRATION"
    if "evaluation" in low or "evaluate" in low:
        return "EVALUATION"
    if "comparison" in low or "compare" in low or "versus" in low or "distinguish" in low or "differentiate" in low:
        return "COMPARISON"
    if "analysis" in low or "analyze" in low or "analytical" in low:
        return "ANALYSIS"
    if "application" in low or "apply" in low:
        return "APPLICATION"
    if "understanding" in low:
        return "UNDERSTANDING"
    return default


def infer_difficulty(title_or_prompt: str, is_integrated=False, is_cross=False):
    low = title_or_prompt.lower()
    if is_cross:
        return "ADVANCED"
    if "long, difficult" in low or "deep conceptual" in low:
        return "HARD"
    if is_integrated or "long" in low or "deep analysis" in low:
        return "HARD"
    if "medium" in low or "application" in low or "comparison" in low or "analysis" in low:
        return "MEDIUM"
    return "MEDIUM"


def parse_mcq_block(lines, *, chapter_num, lesson, is_integrated=False, is_cross=False):
    # Extract header if present
    title = None
    idx = 0
    first = lines[0]
    m_qtitle = re.match(r"^Question\s+(\d+)\s*(?:[—-]\s*(.*))?$", first)
    m_num_inline = re.match(r"^(\d+)\.\s+(.*)$", first)
    m_qdot_inline = re.match(r"^Question\s+(\d+)\.\s+(.*)$", first)

    if m_qtitle:
        q_num = int(m_qtitle.group(1))
        title = (m_qtitle.group(2) or "").strip() or None
        idx = 1
    elif m_qdot_inline:
        q_num = int(m_qdot_inline.group(1))
        prompt_parts = [m_qdot_inline.group(2).strip()]
        idx = 1
    elif m_num_inline:
        q_num = int(m_num_inline.group(1))
        prompt_parts = [m_num_inline.group(2).strip()]
        idx = 1
    else:
        raise ValueError(f"Unrecognized MCQ start: {first}")

    if m_qtitle:
        prompt_parts = []

    opt_re = re.compile(r"^([A-D])\.\s+(.*)$")
    while idx < len(lines) and not opt_re.match(lines[idx]):
        prompt_parts.append(lines[idx])
        idx += 1

    prompt = "\n".join(prompt_parts).strip()

    options = []
    while idx < len(lines):
        m_opt = opt_re.match(lines[idx])
        if not m_opt:
            break
        options.append({"label": m_opt.group(1), "text": m_opt.group(2).strip()})
        idx += 1

    if len(options) != 4:
        raise ValueError(f"Ch{chapter_num} Q{q_num} expected 4 options, got {len(options)}: {lines}")

    # Correct answer line
    correct_label = None
    while idx < len(lines):
        m_ans = re.match(r"^Correct answer:\s*([A-D])(?:\b.*)?$", lines[idx], re.I)
        if m_ans:
            correct_label = m_ans.group(1).upper()
            idx += 1
            break
        idx += 1
    if not correct_label:
        raise ValueError(f"Missing correct answer in Ch{chapter_num} Q{q_num}")

    explanation_parts = []
    distractors = {}
    concepts = []
    chapter_connections_raw = None

    while idx < len(lines):
        line = lines[idx]
        if line.startswith("Concepts tested:") or line.startswith("Concepts involved:"):
            concepts_str = line.split(":", 1)[1].strip().rstrip(".")
            concepts = [c.strip() for c in re.split(r"[;,]", concepts_str) if c.strip()]
        elif line.startswith("Chapter and topic connections:"):
            chapter_connections_raw = line.split(":", 1)[1].strip()
        else:
            m_dist = re.match(r"^(?:-\s*)?([A-D])(?:\s+is incorrect:?|\s*:)\s*(.*)$", line)
            m_multi_dist = re.match(r"^(?:-\s*)?([A-D](?:,\s*[A-D])+(?:,\s*and\s*[A-D])?)\s+are incorrect:?\s*(.*)$", line)
            if m_multi_dist:
                letters = re.findall(r"\b([A-D])\b", m_multi_dist.group(1))
                reason = m_multi_dist.group(2).strip()
                for lt in letters:
                    distractors[lt] = reason
            elif m_dist:
                lt = m_dist.group(1)
                reason = m_dist.group(2).strip()
                # Check if line is "- A is incorrect: ..." or "A is incorrect because..."
                if "is incorrect" in line:
                    reason = re.sub(r"^(?:-\s*)?[A-D]\s+is incorrect:?\s*", "", line).strip()
                    if reason.startswith("because "):
                        reason = "Incorrect " + reason
                distractors[lt] = reason
            else:
                clean_line = re.sub(r"^(?:Explanation(?: and reasoning)?:)\s*", "", line, flags=re.I).strip()
                if clean_line:
                    explanation_parts.append(clean_line)
        idx += 1

    # Also handle inline distractor sentences inside Chapter 5 integrated MCQs (where explanation paragraph contains "X is incorrect / uses ...")
    full_explanation = "\n".join(explanation_parts).strip()

    for opt in options:
        opt["isCorrect"] = opt["label"] == correct_label
        if not opt["isCorrect"]:
            opt["distractorExplanation"] = distractors.get(opt["label"], None)
        else:
            opt["distractorExplanation"] = None

    cog = infer_cognitive_level((title or "") + " " + prompt, "INTEGRATION" if (is_integrated or is_cross) else "UNDERSTANDING")
    diff = infer_difficulty((title or "") + " " + prompt, is_integrated=is_integrated, is_cross=is_cross)

    return {
        "chapterNumber": chapter_num,
        "lesson": lesson,
        "questionNumberRef": q_num,
        "title": title,
        "prompt": prompt,
        "questionType": "MCQ",
        "difficulty": diff,
        "cognitiveLevel": cog,
        "marks": 1,
        "options": options,
        "explanation": full_explanation,
        "concepts": concepts,
        "chapterConnectionsRaw": chapter_connections_raw,
        "isIntegrated": is_integrated,
        "isCrossChapter": is_cross,
    }


def parse_tf_block(lines, *, chapter_num, lesson, is_cross=False):
    first = lines[0]
    m_q = re.match(r"^Question\s+(\d+)$", first)
    m_num = re.match(r"^(\d+)\.\s+(.*)$", first)
    idx = 1
    if m_q:
        q_num = int(m_q.group(1))
        prompt_parts = []
    elif m_num:
        q_num = int(m_num.group(1))
        prompt_parts = [m_num.group(2).strip()]
    else:
        raise ValueError(f"Unrecognized TF start: {first}")

    correct_bool = None
    while idx < len(lines):
        l = lines[idx]
        if l in ("True", "False", "Answer: True", "Answer: False"):
            correct_bool = l.endswith("True")
            idx += 1
            break
        prompt_parts.append(l)
        idx += 1

    if correct_bool is None:
        raise ValueError(f"Missing True/False answer for Ch{chapter_num} Q{q_num}")

    corrected_statement = None
    explanation_parts = []
    concepts = []
    chapter_connections_raw = None

    while idx < len(lines):
        l = lines[idx]
        if l.startswith("Correct statement:") or l.startswith("Correction:"):
            corrected_statement = l.split(":", 1)[1].strip()
        elif l.startswith("Concepts tested:") or l.startswith("Concepts involved:"):
            concepts_str = l.split(":", 1)[1].strip().rstrip(".")
            concepts = [c.strip() for c in re.split(r"[;,]", concepts_str) if c.strip()]
        elif l.startswith("Chapter and topic connections:"):
            chapter_connections_raw = l.split(":", 1)[1].strip()
        else:
            clean_l = re.sub(r"^Explanation:\s*", "", l, flags=re.I).strip()
            if clean_l:
                explanation_parts.append(clean_l)
        idx += 1

    prompt = "\n".join(prompt_parts).strip()
    return {
        "chapterNumber": chapter_num,
        "lesson": lesson,
        "questionNumberRef": q_num,
        "title": None,
        "prompt": prompt,
        "questionType": "TRUE_FALSE",
        "difficulty": "HARD" if is_cross else "MEDIUM",
        "cognitiveLevel": "INTEGRATION" if is_cross else infer_cognitive_level(prompt, "UNDERSTANDING"),
        "marks": 1,
        "correctBool": correct_bool,
        "correctedStatement": corrected_statement,
        "explanation": "\n".join(explanation_parts).strip(),
        "concepts": concepts,
        "chapterConnectionsRaw": chapter_connections_raw,
        "isIntegrated": is_cross,
        "isCrossChapter": is_cross,
    }


def parse_sa_block(lines, *, chapter_num, lesson, is_cross=False):
    first = lines[0]
    m_ch3 = re.match(r"^Question\s+(\d+)\s*[—-]\s*(.*?)(?:\((\d+)\s*marks?\))?$", first, re.I)
    m_ch4 = re.match(r"^Question\s+(\d+)\.\s*(.*?)(?:\((\d+)\s*marks?\))?$", first, re.I)
    m_ch5 = re.match(r"^(\d+)\.\s*(.*)$", first)
    m_cross = re.match(r"^Question\s+(\d+)\s*[—-]\s*(\d+)\s*marks?$", first, re.I)

    title = None
    marks = 2
    prompt_parts = []
    idx = 1

    if m_cross:
        q_num = int(m_cross.group(1))
        marks = int(m_cross.group(2))
    elif m_ch3:
        q_num = int(m_ch3.group(1))
        rest = m_ch3.group(2).strip()
        if m_ch3.group(3):
            marks = int(m_ch3.group(3))
        if ":" in rest:
            prefix, qtxt = rest.split(":", 1)
            title = prefix.strip()
            prompt_parts.append(qtxt.strip())
        else:
            prompt_parts.append(rest)
    elif m_ch4:
        q_num = int(m_ch4.group(1))
        prompt_parts.append(m_ch4.group(2).strip())
        if m_ch4.group(3):
            marks = int(m_ch4.group(3))
    elif m_ch5:
        q_num = int(m_ch5.group(1))
        prompt_parts.append(m_ch5.group(2).strip())
        marks = 2
    else:
        raise ValueError(f"Unrecognized SA start: {first}")

    # Collect prompt until Expected answer: or Answer:
    while idx < len(lines) and not re.match(r"^(Expected answer:|Answer:)", lines[idx], re.I):
        prompt_parts.append(lines[idx])
        idx += 1

    model_answer_parts = []
    explanation_parts = []
    essential_points = []
    key_concept = None
    concepts = []
    chapter_connections_raw = None

    section = "answer"
    while idx < len(lines):
        l = lines[idx]
        if re.match(r"^(Expected answer:|Answer:)\s*(.*)$", l, re.I):
            rem = re.sub(r"^(Expected answer:|Answer:)\s*", "", l, flags=re.I).strip()
            section = "answer"
            if rem:
                model_answer_parts.append(rem)
        elif re.match(r"^(Explanation:|Reasoning:)\s*(.*)$", l, re.I):
            rem = re.sub(r"^(Explanation:|Reasoning:)\s*", "", l, flags=re.I).strip()
            section = "explanation"
            if rem:
                explanation_parts.append(rem)
        elif re.match(r"^(Essential points for marks:|Marks:|Marking guide:)\s*(.*)$", l, re.I):
            rem = re.sub(r"^(Essential points for marks:|Marks:|Marking guide:)\s*", "", l, flags=re.I).strip()
            section = "points"
            if rem:
                essential_points.append(rem)
        elif l.startswith("Key concept:"):
            key_concept = l.split(":", 1)[1].strip()
            essential_points.append(key_concept)
        elif l.startswith("Concepts tested:") or l.startswith("Concepts involved:"):
            concepts_str = l.split(":", 1)[1].strip().rstrip(".")
            concepts = [c.strip() for c in re.split(r"[;,]", concepts_str) if c.strip()]
        elif l.startswith("Chapter and topic connections:"):
            chapter_connections_raw = l.split(":", 1)[1].strip()
        else:
            if section == "answer":
                model_answer_parts.append(l)
            elif section == "explanation":
                explanation_parts.append(l)
            elif section == "points":
                essential_points.append(l.lstrip("- ").strip())
        idx += 1

    prompt = "\n".join(prompt_parts).strip()
    model_answer = "\n".join(model_answer_parts).strip()
    explanation = "\n".join(explanation_parts).strip()
    if not explanation and key_concept:
        explanation = f"Key concept: {key_concept}"

    return {
        "chapterNumber": chapter_num,
        "lesson": lesson,
        "questionNumberRef": q_num,
        "title": title,
        "prompt": prompt,
        "questionType": "SHORT_ANSWER",
        "difficulty": infer_difficulty((title or "") + " " + prompt, is_cross=is_cross),
        "cognitiveLevel": "INTEGRATION" if is_cross else infer_cognitive_level((title or "") + " " + prompt, "ANALYSIS"),
        "marks": marks,
        "modelAnswer": model_answer,
        "essentialPoints": essential_points,
        "keyConcept": key_concept,
        "explanation": explanation,
        "concepts": concepts,
        "chapterConnectionsRaw": chapter_connections_raw,
        "isIntegrated": is_cross,
        "isCrossChapter": is_cross,
    }


def split_into_question_blocks(section_paras, start_pattern, stop_patterns=()):
    blocks = []
    cur_lesson = None
    cur_block = []
    for p in section_paras:
        if any(p.startswith(sp) for sp in stop_patterns):
            break
        if p.startswith("Lesson "):
            if cur_block:
                blocks.append((cur_lesson, cur_block))
                cur_block = []
            cur_lesson = p
            continue
        if re.match(start_pattern, p):
            if cur_block:
                blocks.append((cur_lesson, cur_block))
            cur_block = [p]
        else:
            if cur_block:
                cur_block.append(p)
    if cur_block:
        blocks.append((cur_lesson, cur_block))
    return blocks


def ch5_topic_for_q(q_num: int):
    # Derived strictly from Chapter 5 Coverage Report in logic .docx
    if q_num in (1, 2, 61, 62) or q_num in (41, 42, 43):
        return "Meaning and Types of Fallacies"
    if q_num in (3, 4, 5, 6, 7, 8, 9, 10, 21, 22, 23, 24, 25, 26, 34) or (44 <= q_num <= 48) or q_num in (64, 66):
        return "Fallacies of Relevance"
    if q_num in (11, 12, 13, 14, 15, 16, 35, 37, 38) or (49 <= q_num <= 53) or q_num in (65, 67):
        return "Fallacies of Weak Induction"
    if q_num in (17, 18, 19, 20, 39) or (54 <= q_num <= 56) or q_num == 68:
        return "Fallacies of Presumption"
    if q_num in (27, 28, 57, 58, 69):
        return "Fallacies of Ambiguity"
    if q_num in (29, 30, 31, 32, 59, 60, 70):
        return "Fallacies of Grammatical Analogy"
    return "Integrated Fallacy Evaluation"


def ch4_sa_topic_for_q(q_num: int):
    if q_num in (61, 62):
        return "Lesson 1: Meaning of Critical Thinking"
    if q_num in (63, 64):
        return "Lesson 2: Standards of Critical Thinking"
    if q_num in (65, 66):
        return "Lesson 3: Codes of Intellectual Conduct"
    if q_num in (67, 68, 69):
        return "Lesson 5: Barriers to Critical Thinking"
    return "Lesson 4: Characteristics of Critical Thinking"


def main():
    paras = clean_merged_headers(load_paragraphs(DOCX_PATH))

    def find_idx(prefix, start=0):
        for i in range(start, len(paras)):
            if paras[i].startswith(prefix):
                return i
        raise ValueError(f"Could not find {prefix}")

    i_ch3_p1 = find_idx("Part I — Multiple-Choice Questions")
    i_ch3_p2 = find_idx("Part II — True or False Questions")
    i_ch3_p3 = find_idx("Part III — Short-Answer and Essay Questions")
    i_ch3_rep = find_idx("Chapter 3 — Final Coverage Report")
    i_ch3_int = find_idx("Chapter 3: Logic and Language", i_ch3_rep)
    i_ch4_int = find_idx("Chapter 4: Basic Concepts of Critical Thinking", i_ch3_int)
    i_ch4_cov = find_idx("Coverage of Integrated Questions", i_ch4_int)
    i_ch4_bank = find_idx("Chapter 4: Basic Concepts of Critical Thinking — Examination Question Bank", i_ch4_cov)
    i_ch4_p1 = find_idx("Part I — Multiple-Choice Questions (40)", i_ch4_bank)
    i_ch4_p2 = find_idx("Part II — True/False Questions (20)", i_ch4_p1)
    i_ch4_p3 = find_idx("Part III — Short-Answer Questions (10)", i_ch4_p2)
    i_ch4_rep = find_idx("Chapter 4 — Coverage and Examination Preparation", i_ch4_p3)
    i_ch5_bank = find_idx("Chapter 5: Informal Fallacies — University Examination Question Bank", i_ch4_rep)
    i_ch5_p1 = find_idx("Part I: Multiple-Choice Questions (1–40)", i_ch5_bank)
    i_ch5_p2 = find_idx("Part II: True/False Questions (41–60)", i_ch5_p1)
    i_ch5_p3 = find_idx("Part III: Short-Answer Questions (61–70)", i_ch5_p2)
    i_ch5_rep = find_idx("Chapter 5 Coverage Report", i_ch5_p3)
    i_ch5_int = find_idx("Chapter 5: Integrated Multiple-Choice Questions on Fallacies", i_ch5_rep)
    i_ch5_int_cov = find_idx("Coverage of the 20 integrated questions", i_ch5_int)
    i_cross = find_idx("Cross-Chapter Conceptual Examination Questions", i_ch5_int_cov)
    i_cross_p1 = find_idx("Part I: Multiple-Choice Questions", i_cross)
    i_cross_p2 = find_idx("Part II: True/False Questions", i_cross_p1)
    i_cross_p3 = find_idx("Part III: Short-Answer Questions", i_cross_p2)
    i_cross_rep = find_idx("Cross-Chapter Coverage Report", i_cross_p3)

    questions = []

    # 1. Ch3 MCQ (1..30)
    for lesson, blk in split_into_question_blocks(paras[i_ch3_p1 + 1 : i_ch3_p2], r"^Question\s+\d+"):
        questions.append(parse_mcq_block(blk, chapter_num=3, lesson=lesson))
    # 2. Ch3 T/F (31..45)
    for lesson, blk in split_into_question_blocks(paras[i_ch3_p2 + 1 : i_ch3_p3], r"^Question\s+\d+"):
        questions.append(parse_tf_block(blk, chapter_num=3, lesson=lesson))
    # 3. Ch3 SA (46..60)
    for lesson, blk in split_into_question_blocks(paras[i_ch3_p3 + 1 : i_ch3_rep], r"^Question\s+\d+"):
        questions.append(parse_sa_block(blk, chapter_num=3, lesson=lesson))
    # 4. Ch3 Integrated MCQs (1..15)
    for lesson, blk in split_into_question_blocks(paras[i_ch3_int + 2 : i_ch4_int], r"^\d+\.\s"):
        questions.append(parse_mcq_block(blk, chapter_num=3, lesson="Integrated: Logic and Language", is_integrated=True))
    # 5. Ch4 Integrated MCQs (1..15)
    for lesson, blk in split_into_question_blocks(paras[i_ch4_int + 2 : i_ch4_cov], r"^\d+\.\s"):
        questions.append(parse_mcq_block(blk, chapter_num=4, lesson="Integrated: Critical Thinking", is_integrated=True))
    # 6. Ch4 MCQ (1..40)
    for lesson, blk in split_into_question_blocks(paras[i_ch4_p1 + 2 : i_ch4_p2], r"^Question\s+\d+"):
        questions.append(parse_mcq_block(blk, chapter_num=4, lesson=lesson))
    # 7. Ch4 T/F (41..60)
    for lesson, blk in split_into_question_blocks(paras[i_ch4_p2 + 2 : i_ch4_p3], r"^Question\s+\d+"):
        questions.append(parse_tf_block(blk, chapter_num=4, lesson=lesson))
    # 8. Ch4 SA (61..70)
    for _, blk in split_into_question_blocks(paras[i_ch4_p3 + 2 : i_ch4_rep], r"^Question\s+\d+\."):
        q = parse_sa_block(blk, chapter_num=4, lesson="Lesson 1: Meaning of Critical Thinking")
        q["lesson"] = ch4_sa_topic_for_q(q["questionNumberRef"])
        questions.append(q)
    # 9. Ch5 MCQ (1..40)
    for _, blk in split_into_question_blocks(paras[i_ch5_p1 + 1 : i_ch5_p2], r"^\d+\.\s"):
        q = parse_mcq_block(blk, chapter_num=5, lesson="Fallacies")
        q["lesson"] = ch5_topic_for_q(q["questionNumberRef"])
        questions.append(q)
    # 10. Ch5 T/F (41..60)
    for _, blk in split_into_question_blocks(paras[i_ch5_p2 + 2 : i_ch5_p3], r"^\d+\.\s"):
        q = parse_tf_block(blk, chapter_num=5, lesson="Fallacies")
        q["lesson"] = ch5_topic_for_q(q["questionNumberRef"])
        questions.append(q)
    # 11. Ch5 SA (61..70)
    for _, blk in split_into_question_blocks(paras[i_ch5_p3 + 2 : i_ch5_rep], r"^\d+\.\s"):
        q = parse_sa_block(blk, chapter_num=5, lesson="Fallacies")
        q["lesson"] = ch5_topic_for_q(q["questionNumberRef"])
        questions.append(q)
    # 12. Ch5 Integrated MCQs (1..20)
    for _, blk in split_into_question_blocks(paras[i_ch5_int + 4 : i_ch5_int_cov], r"^Question\s+\d+\."):
        questions.append(parse_mcq_block(blk, chapter_num=5, lesson="Integrated Fallacy Evaluation", is_integrated=True))
    # 13. Cross-Chapter MCQ (1..20)
    for _, blk in split_into_question_blocks(paras[i_cross_p1 + 2 : i_cross_p2], r"^Question\s+\d+$"):
        questions.append(parse_mcq_block(blk, chapter_num=0, lesson="Cross-Chapter Integration", is_integrated=True, is_cross=True))
    # 14. Cross-Chapter T/F (21..27)
    for _, blk in split_into_question_blocks(paras[i_cross_p2 + 2 : i_cross_p3], r"^Question\s+\d+$"):
        questions.append(parse_tf_block(blk, chapter_num=0, lesson="Cross-Chapter Integration", is_cross=True))
    # 15. Cross-Chapter SA (28..32)
    for _, blk in split_into_question_blocks(paras[i_cross_p3 + 2 : i_cross_rep], r"^Question\s+\d+\s*[—-]"):
        questions.append(parse_sa_block(blk, chapter_num=0, lesson="Cross-Chapter Integration", is_cross=True))

    OUT_PATH.write_text(json.dumps(questions, indent=2, ensure_ascii=False), encoding="utf-8")

    # Summary stats
    by_type = {}
    by_ch = {}
    for q in questions:
        by_type[q["questionType"]] = by_type.get(q["questionType"], 0) + 1
        by_ch[q["chapterNumber"]] = by_ch.get(q["chapterNumber"], 0) + 1

    print(f"Extracted {len(questions)} questions -> {OUT_PATH}")
    print("By type:", by_type)
    print("By chapter (0 = Cross-Chapter):", by_ch)


if __name__ == "__main__":
    main()
