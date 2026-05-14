const QUESTION_LIMIT = 50;
const STORAGE_PREFIX = "nt-rv-outline";

const rawBooks = Array.isArray(window.NT_DATA?.books) ? window.NT_DATA.books : [];

const elements = {
  bookCount: document.getElementById("bookCount"),
  questionPerBook: document.getElementById("questionPerBook"),
  completedBooks: document.getElementById("completedBooks"),
  bestOverall: document.getElementById("bestOverall"),
  libraryPanel: document.getElementById("libraryPanel"),
  quizPanel: document.getElementById("quizPanel"),
  summaryPanel: document.getElementById("summaryPanel"),
  bookGrid: document.getElementById("bookGrid"),
  bookFilter: document.getElementById("bookFilter"),
  clearFilterButton: document.getElementById("clearFilterButton"),
  backButton: document.getElementById("backButton"),
  restartButton: document.getElementById("restartButton"),
  nextButton: document.getElementById("nextButton"),
  chooseAnotherButton: document.getElementById("chooseAnotherButton"),
  playAgainButton: document.getElementById("playAgainButton"),
  sectionTag: document.getElementById("sectionTag"),
  questionTitle: document.getElementById("questionTitle"),
  questionPrompt: document.getElementById("questionPrompt"),
  answers: document.getElementById("answers"),
  feedback: document.getElementById("feedback"),
  feedbackState: document.getElementById("feedbackState"),
  feedbackSource: document.getElementById("feedbackSource"),
  feedbackText: document.getElementById("feedbackText"),
  progressFill: document.getElementById("progressFill"),
  progressText: document.getElementById("progressText"),
  progressPercent: document.getElementById("progressPercent"),
  scoreCount: document.getElementById("scoreCount"),
  questionCount: document.getElementById("questionCount"),
  summaryTitle: document.getElementById("summaryTitle"),
  finalScore: document.getElementById("finalScore"),
  finalPercent: document.getElementById("finalPercent"),
  finalCorrect: document.getElementById("finalCorrect"),
  finalWrong: document.getElementById("finalWrong"),
  finalBest: document.getElementById("finalBest"),
  reviewLead: document.getElementById("reviewLead"),
  reviewList: document.getElementById("reviewList"),
};

if (!rawBooks.length) {
  document.body.classList.add("data-missing");
  const fallback = document.createElement("div");
  fallback.className = "panel";
  fallback.style.cssText =
    "max-width: 720px; margin: 48px auto; padding: 24px; border-radius: 24px;";
  fallback.textContent = "題庫資料尚未載入，請確認 data/nt-data.js 是否存在。";
  document.body.appendChild(fallback);
  throw new Error("window.NT_DATA.books is missing");
}

function hashString(input) {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function random() {
    a += 0x6d2b79f5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(values, rng) {
  const array = values.slice();
  for (let i = array.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [array[i], array[j]] = [array[j], array[i]];
  }
  return array;
}

function sample(values, count, rng) {
  return shuffle(values, rng).slice(0, count);
}

function unique(values) {
  return [...new Set(values)];
}

function padded(value) {
  return String(value).padStart(2, "0");
}

function getBestKey(bookId) {
  return `${STORAGE_PREFIX}:best:${bookId}`;
}

function getSelectedBookKey() {
  return `${STORAGE_PREFIX}:selected`;
}

function loadBestScore(bookId) {
  try {
    return Number(localStorage.getItem(getBestKey(bookId)) || 0);
  } catch {
    return 0;
  }
}

function saveBestScore(bookId, score) {
  try {
    localStorage.setItem(getBestKey(bookId), String(score));
  } catch {
    // file:// or privacy-restricted contexts may block storage.
  }
}

function loadSelectedBookId() {
  try {
    return localStorage.getItem(getSelectedBookKey()) || rawBooks[0].id;
  } catch {
    return rawBooks[0].id;
  }
}

function saveSelectedBookId(bookId) {
  try {
    localStorage.setItem(getSelectedBookKey(), bookId);
  } catch {
    // ignore
  }
}

function cleanText(value) {
  return String(value).replace(/\s+/g, " ").trim();
}

function buildBook(rawBook) {
  const nodes = rawBook.outline.map((item, index) => ({
    id: `${rawBook.id}-${index + 1}`,
    index,
    marker: cleanText(item.marker),
    title: cleanText(item.title),
    range: cleanText(item.range),
    level: Number(item.level),
    parentIndex: null,
    children: [],
    ancestors: [],
    siblingIndex: 0,
    siblingsCount: 0,
    prevSiblingIndex: null,
    nextSiblingIndex: null,
    topAncestorIndex: null,
  }));

  const stack = [];
  nodes.forEach((node) => {
    while (stack.length >= node.level) {
      stack.pop();
    }

    node.ancestors = stack.map((ancestor) => ancestor.index);
    node.parentIndex = node.ancestors.length ? node.ancestors[node.ancestors.length - 1] : null;
    node.topAncestorIndex = node.ancestors.length ? node.ancestors[0] : node.index;

    if (node.parentIndex !== null) {
      nodes[node.parentIndex].children.push(node.index);
    }

    stack[node.level - 1] = node;
  });

  const siblingGroups = new Map();
  nodes.forEach((node) => {
    const key = node.parentIndex === null ? "root" : String(node.parentIndex);
    if (!siblingGroups.has(key)) {
      siblingGroups.set(key, []);
    }
    siblingGroups.get(key).push(node.index);
  });

  siblingGroups.forEach((indices) => {
    indices.forEach((nodeIndex, position) => {
      const node = nodes[nodeIndex];
      node.siblingIndex = position;
      node.siblingsCount = indices.length;
      node.prevSiblingIndex = position > 0 ? indices[position - 1] : null;
      node.nextSiblingIndex = position < indices.length - 1 ? indices[position + 1] : null;
    });
  });

  const topLevelNodes = nodes.filter((node) => node.level === 1);
  const maxLevel = Math.max(...nodes.map((node) => node.level));

  return {
    ...rawBook,
    nodes,
    topLevelNodes,
    maxLevel,
    totalNodes: nodes.length,
    totalTopLevel: topLevelNodes.length,
    bestScore: loadBestScore(rawBook.id),
  };
}

const books = rawBooks.map(buildBook);
const bookById = new Map(books.map((book) => [book.id, book]));

const state = {
  selectedBookId: loadSelectedBookId(),
  quiz: null,
  filter: "",
};

function getTopLevelNodes(book) {
  return book.topLevelNodes;
}

function getNode(book, index) {
  return book.nodes[index];
}

function levelLabel(level) {
  return `第${level}級`;
}

function buildTextChoices(correct, pool, rng, count = 4) {
  const candidatePool = unique(pool).filter((item) => item !== correct);
  const distractors = sample(candidatePool, count - 1, rng);
  const choices = shuffle([correct, ...distractors], rng);
  while (choices.length < count) {
    const fallback = `${correct}${choices.length + 1}`;
    if (!choices.includes(fallback)) {
      choices.push(fallback);
    }
  }
  return choices;
}

function buildNumberChoices(correct, rng, maxHint = correct + 6, minHint = Math.max(0, correct - 6)) {
  const candidates = new Set([correct]);
  for (let offset = 1; offset <= 6; offset += 1) {
    if (correct - offset >= minHint) {
      candidates.add(correct - offset);
    }
    if (correct + offset <= maxHint) {
      candidates.add(correct + offset);
    }
  }
  const choices = shuffle([...candidates], rng).slice(0, 4);
  if (!choices.includes(correct)) {
    choices[0] = correct;
  }
  return shuffle(choices, rng);
}

function buildLevelChoices(actual, maxLevel, rng) {
  const values = new Set([actual]);
  for (let level = 1; level <= Math.max(maxLevel, 6); level += 1) {
    values.add(level);
  }
  return shuffle([...values], rng)
    .slice(0, 4)
    .sort((a, b) => a - b)
    .map((level) => levelLabel(level))
    .sort(() => rng() - 0.5)
    .map((label) => label);
}

function buildTextQuestion({ prompt, correct, pool, rng, source, explain, kind }) {
  const choices = buildTextChoices(correct, pool, rng);
  return {
    kind,
    prompt,
    choices,
    answer: choices.indexOf(correct),
    source,
    explain,
  };
}

function buildNumberQuestion({ prompt, correct, rng, source, explain, kind, minHint, maxHint, label = (value) => String(value) }) {
  const choices = buildNumberChoices(correct, rng, maxHint ?? correct + 6, minHint ?? Math.max(0, correct - 6)).map(label);
  const correctLabel = label(correct);
  return {
    kind,
    prompt,
    choices,
    answer: choices.indexOf(correctLabel),
    source,
    explain,
  };
}

function buildLevelQuestion({ prompt, actual, maxLevel, rng, source, explain, kind }) {
  const labels = [];
  for (let level = 1; level <= Math.max(maxLevel, 6); level += 1) {
    labels.push(levelLabel(level));
  }
  const choices = buildTextChoices(levelLabel(actual), labels, rng);
  return {
    kind,
    prompt,
    choices,
    answer: choices.indexOf(levelLabel(actual)),
    source,
    explain,
  };
}

function addQuestion(bucket, seen, question) {
  if (!question) {
    return;
  }

  const signature = `${question.kind}::${question.prompt}::${question.choices.join("|")}::${question.answer}`;
  if (seen.has(signature)) {
    return;
  }

  seen.add(signature);
  bucket.push(question);
}

function buildQuestionBank(book) {
  const rng = mulberry32(hashString(`${book.id}:${book.totalNodes}:${QUESTION_LIMIT}`));
  const questions = [];
  const seen = new Set();
  const topLevels = getTopLevelNodes(book);

  const titlePool = book.nodes.map((node) => node.title);
  const rangePool = book.nodes.map((node) => node.range);
  const parentTitlePool = book.nodes
    .filter((node) => node.parentIndex !== null)
    .map((node) => getNode(book, node.parentIndex).title);
  const topLevelPool = topLevels.map((node) => node.title);

  const promptFamilies = {
    titleToRange: [
      (node) => `按《${book.name}》恢復本綱目，〈${node.title}〉對應哪個範圍？`,
      (node) => `下列哪個範圍正對應〈${node.title}〉？`,
    ],
    rangeToTitle: [
      (node) => `按《${book.name}》恢復本綱目，〈${node.range}〉對應哪個標題？`,
      (node) => `下列哪個標題正對應〈${node.range}〉？`,
    ],
    parentTitle: [
      (node) => `〈${node.title}〉屬於哪一個上層段落？`,
      (node) => `在《${book.name}》綱目中，〈${node.title}〉的直接上層是什麼？`,
    ],
    topAncestor: [
      (node) => `〈${node.title}〉最上層歸屬是哪一個一級大段？`,
      (node) => `在《${book.name}》綱目中，〈${node.title}〉屬於哪個頂層段落？`,
    ],
    nextSibling: [
      (node) => `在同層綱目中，〈${node.title}〉後面緊接著是哪一段？`,
      (node) => `〈${node.title}〉之後的下一項是什麼？`,
    ],
    prevSibling: [
      (node) => `在同層綱目中，〈${node.title}〉前面緊接著是哪一段？`,
      (node) => `〈${node.title}〉之前的上一項是什麼？`,
    ],
    level: [
      (node) => `〈${node.marker}〉在這卷書的綱目中屬於第幾級？`,
      (node) => `按官方綱目，〈${node.title}〉這一層是第幾級？`,
    ],
    siblingOrder: [
      (node) => `在同層項目中，〈${node.title}〉是第幾個？`,
      (node) => `〈${node.title}〉在同層綱目裡排第幾？`,
    ],
    childCount: [
      (node) => `〈${node.title}〉底下共有幾個次級項目？`,
      (node) => `按官方綱目，〈${node.title}〉有幾個子項目？`,
    ],
    firstChild: [
      (node) => `〈${node.title}〉的第一個子項目是什麼？`,
      (node) => `〈${node.title}〉底下首先出現的是哪一項？`,
    ],
    lastChild: [
      (node) => `〈${node.title}〉的最後一個子項目是什麼？`,
      (node) => `〈${node.title}〉底下最後出現的是哪一項？`,
    ],
    topLevelCount: [
      (bookItem) => `《${bookItem.name}》恢復本綱目共有幾個一級大段？`,
      (bookItem) => `這卷書的頂層綱目數目是幾個？`,
    ],
    nodeCount: [
      (bookItem) => `《${bookItem.name}》共有幾個可辨識綱目節點？`,
      (bookItem) => `這卷書的整體綱目節點數是幾個？`,
    ],
    topLevelFirst: [
      (bookItem) => `《${bookItem.name}》的第一個一級大段是什麼？`,
      (bookItem) => `這卷書的頂層綱目第一段是什麼？`,
    ],
    topLevelLast: [
      (bookItem) => `《${bookItem.name}》的最後一個一級大段是什麼？`,
      (bookItem) => `這卷書的頂層綱目最後一段是什麼？`,
    ],
    topLevelOrder: [
      (node) => `〈${node.title}〉是第幾個一級大段？`,
      (node) => `在《${book.name}》綱目中，〈${node.title}〉排在第幾位？`,
    ],
    topLevelAtPosition: [
      (bookItem, position) => `《${bookItem.name}》的第 ${position} 個一級大段是什麼？`,
      (bookItem, position) => `在《${bookItem.name}》綱目中，第 ${position} 個頂層段落是什麼？`,
    ],
  };

  const addTextQuestion = (kind, prompt, correct, pool, source, explain) => {
    addQuestion(
      questions,
      seen,
      buildTextQuestion({
        prompt,
        correct,
        pool,
        rng,
        source,
        explain,
        kind,
      }),
    );
  };

  const addNumberQuestion = (kind, prompt, correct, source, explain, minHint, maxHint) => {
    addQuestion(
      questions,
      seen,
      buildNumberQuestion({
        prompt,
        correct,
        rng,
        source,
        explain,
        kind,
        minHint,
        maxHint,
      }),
    );
  };

  const addLevelQuestion = (kind, prompt, actual, source, explain) => {
    addQuestion(
      questions,
      seen,
      buildLevelQuestion({
        prompt,
        actual,
        maxLevel: book.maxLevel,
        rng,
        source,
        explain,
        kind,
      }),
    );
  };

  topLevels.forEach((node, position) => {
    const source = `${book.name}綱目｜${node.marker} ${node.title}`;
    addTextQuestion(
      "top-order-title",
      promptFamilies.topLevelAtPosition[0](book, position + 1),
      node.title,
      topLevelPool,
      source,
      `這是《${book.name}》綱目的第 ${position + 1} 個一級大段。`,
    );
    addTextQuestion(
      "top-order-title-alt",
      promptFamilies.topLevelAtPosition[1](book, position + 1),
      node.title,
      topLevelPool,
      source,
      `這是《${book.name}》綱目的第 ${position + 1} 個一級大段。`,
    );

    addNumberQuestion(
      "top-order-position",
      promptFamilies.topLevelOrder[0](node),
      position + 1,
      source,
      `這一題直接考《${book.name}》的頂層順序。`,
      1,
      topLevels.length,
    );
    addNumberQuestion(
      "top-order-position-alt",
      promptFamilies.topLevelOrder[1](node),
      position + 1,
      source,
      `這一題直接考《${book.name}》的頂層順序。`,
      1,
      topLevels.length,
    );
  });

  addNumberQuestion(
    "book-top-count",
    promptFamilies.topLevelCount[0](book),
    book.totalTopLevel,
    `${book.name}綱目`,
    `《${book.name}》的綱目一級大段數目。`,
    1,
    Math.max(book.totalTopLevel + 4, 8),
  );
  addNumberQuestion(
    "book-top-count-alt",
    promptFamilies.topLevelCount[1](book),
    book.totalTopLevel,
    `${book.name}綱目`,
    `《${book.name}》的綱目一級大段數目。`,
    1,
    Math.max(book.totalTopLevel + 4, 8),
  );

  addNumberQuestion(
    "book-node-count",
    promptFamilies.nodeCount[0](book),
    book.totalNodes,
    `${book.name}綱目`,
    `《${book.name}》共有 ${book.totalNodes} 個綱目節點。`,
    Math.max(1, book.totalNodes - 6),
    book.totalNodes + 6,
  );
  addNumberQuestion(
    "book-node-count-alt",
    promptFamilies.nodeCount[1](book),
    book.totalNodes,
    `${book.name}綱目`,
    `《${book.name}》共有 ${book.totalNodes} 個綱目節點。`,
    Math.max(1, book.totalNodes - 6),
    book.totalNodes + 6,
  );

  addTextQuestion(
    "book-top-first",
    promptFamilies.topLevelFirst[0](book),
    topLevels[0].title,
    topLevelPool,
    `${book.name}綱目`,
    `《${book.name}》頂層第一段是 ${topLevels[0].title}。`,
  );
  addTextQuestion(
    "book-top-first-alt",
    promptFamilies.topLevelFirst[1](book),
    topLevels[0].title,
    topLevelPool,
    `${book.name}綱目`,
    `《${book.name}》頂層第一段是 ${topLevels[0].title}。`,
  );
  addTextQuestion(
    "book-top-last",
    promptFamilies.topLevelLast[0](book),
    topLevels[topLevels.length - 1].title,
    topLevelPool,
    `${book.name}綱目`,
    `《${book.name}》頂層最後一段是 ${topLevels[topLevels.length - 1].title}。`,
  );
  addTextQuestion(
    "book-top-last-alt",
    promptFamilies.topLevelLast[1](book),
    topLevels[topLevels.length - 1].title,
    topLevelPool,
    `${book.name}綱目`,
    `《${book.name}》頂層最後一段是 ${topLevels[topLevels.length - 1].title}。`,
  );

  topLevels.forEach((node) => {
    const source = `${book.name}綱目｜${node.marker} ${node.title}`;
    const siblingPool = topLevels.map((item) => item.title);
    addNumberQuestion(
      "top-level-order",
      promptFamilies.topLevelOrder[0](node),
      node.siblingIndex + 1,
      source,
      `這一題考的是頂層項目的先後順序。`,
      1,
      topLevels.length,
    );
    addNumberQuestion(
      "top-level-order-alt",
      promptFamilies.topLevelOrder[1](node),
      node.siblingIndex + 1,
      source,
      `這一題考的是頂層項目的先後順序。`,
      1,
      topLevels.length,
    );
    addTextQuestion(
      "top-level-position",
      promptFamilies.topLevelAtPosition[0](book, node.siblingIndex + 1),
      node.title,
      siblingPool,
      source,
      `這一題是在問頂層順序與對應標題。`,
    );
    addTextQuestion(
      "top-level-position-alt",
      promptFamilies.topLevelAtPosition[1](book, node.siblingIndex + 1),
      node.title,
      siblingPool,
      source,
      `這一題是在問頂層順序與對應標題。`,
    );
  });

  book.nodes.forEach((node) => {
    const source = `${book.name}綱目｜${node.marker} ${node.title} ${node.range}`;
    const sameLevelPool = book.nodes.filter((item) => item.level === node.level).map((item) => item.range);
    const siblingTitles = node.parentIndex === null
      ? topLevelPool
      : getNode(book, node.parentIndex).children.map((index) => getNode(book, index).title);
    const siblingNumbers = node.parentIndex === null
      ? topLevels.map((item) => item.siblingIndex + 1)
      : getNode(book, node.parentIndex).children.map((_, position) => position + 1);
    const parentPool = node.parentIndex === null ? topLevelPool : book.nodes.filter((item) => item.level === node.level - 1).map((item) => item.title);
    const topAncestorTitle = getNode(book, node.topAncestorIndex).title;
    const childTitles = node.children.map((index) => getNode(book, index).title);

    addTextQuestion(
      "title-to-range",
      promptFamilies.titleToRange[0](node),
      node.range,
      rangePool,
      source,
      `這題直接對應到《${book.name}》的綱目範圍。`,
    );
    addTextQuestion(
      "title-to-range-alt",
      promptFamilies.titleToRange[1](node),
      node.range,
      rangePool,
      source,
      `這題直接對應到《${book.name}》的綱目範圍。`,
    );
    addTextQuestion(
      "range-to-title",
      promptFamilies.rangeToTitle[0](node),
      node.title,
      titlePool,
      source,
      `這題直接對應到《${book.name}》的綱目標題。`,
    );
    addTextQuestion(
      "range-to-title-alt",
      promptFamilies.rangeToTitle[1](node),
      node.title,
      titlePool,
      source,
      `這題直接對應到《${book.name}》的綱目標題。`,
    );

    addLevelQuestion(
      "level",
      promptFamilies.level[0](node),
      node.level,
      source,
      `這是《${book.name}》綱目的第 ${node.level} 級。`,
    );
    addLevelQuestion(
      "level-alt",
      promptFamilies.level[1](node),
      node.level,
      source,
      `這是《${book.name}》綱目的第 ${node.level} 級。`,
    );

    addNumberQuestion(
      "sibling-order",
      promptFamilies.siblingOrder[0](node),
      node.siblingIndex + 1,
      source,
      `這題直接問同層中的順序。`,
      1,
      Math.max(node.siblingsCount, 6),
    );
    addNumberQuestion(
      "sibling-order-alt",
      promptFamilies.siblingOrder[1](node),
      node.siblingIndex + 1,
      source,
      `這題直接問同層中的順序。`,
      1,
      Math.max(node.siblingsCount, 6),
    );

    if (node.parentIndex !== null) {
      const parent = getNode(book, node.parentIndex);
      addTextQuestion(
        "parent-title",
        promptFamilies.parentTitle[0](node),
        parent.title,
        parentPool,
        source,
        `這題考的是直接上層段落。`,
      );
      addTextQuestion(
        "parent-title-alt",
        promptFamilies.parentTitle[1](node),
        parent.title,
        parentPool,
        source,
        `這題考的是直接上層段落。`,
      );

      addTextQuestion(
        "top-ancestor",
        promptFamilies.topAncestor[0](node),
        topAncestorTitle,
        topLevelPool,
        source,
        `這題考的是最上層的大段。`,
      );
      addTextQuestion(
        "top-ancestor-alt",
        promptFamilies.topAncestor[1](node),
        topAncestorTitle,
        topLevelPool,
        source,
        `這題考的是最上層的大段。`,
      );
    }

    if (node.prevSiblingIndex !== null) {
      const prev = getNode(book, node.prevSiblingIndex);
      addTextQuestion(
        "prev-sibling",
        promptFamilies.prevSibling[0](node),
        prev.title,
        siblingTitles,
        source,
        `這題考的是同層前一項。`,
      );
      addTextQuestion(
        "prev-sibling-alt",
        promptFamilies.prevSibling[1](node),
        prev.title,
        siblingTitles,
        source,
        `這題考的是同層前一項。`,
      );
    }

    if (node.nextSiblingIndex !== null) {
      const next = getNode(book, node.nextSiblingIndex);
      addTextQuestion(
        "next-sibling",
        promptFamilies.nextSibling[0](node),
        next.title,
        siblingTitles,
        source,
        `這題考的是同層後一項。`,
      );
      addTextQuestion(
        "next-sibling-alt",
        promptFamilies.nextSibling[1](node),
        next.title,
        siblingTitles,
        source,
        `這題考的是同層後一項。`,
      );
    }

    if (node.children.length > 0) {
      addNumberQuestion(
        "child-count",
        promptFamilies.childCount[0](node),
        node.children.length,
        source,
        `這題考的是子項數量。`,
        0,
        Math.max(node.children.length + 4, 6),
      );
      addNumberQuestion(
        "child-count-alt",
        promptFamilies.childCount[1](node),
        node.children.length,
        source,
        `這題考的是子項數量。`,
        0,
        Math.max(node.children.length + 4, 6),
      );

      addTextQuestion(
        "first-child",
        promptFamilies.firstChild[0](node),
        getNode(book, node.children[0]).title,
        childTitles,
        source,
        `這題考的是子項的先後順序。`,
      );
      addTextQuestion(
        "first-child-alt",
        promptFamilies.firstChild[1](node),
        getNode(book, node.children[0]).title,
        childTitles,
        source,
        `這題考的是子項的先後順序。`,
      );

      addTextQuestion(
        "last-child",
        promptFamilies.lastChild[0](node),
        getNode(book, node.children[node.children.length - 1]).title,
        childTitles,
        source,
        `這題考的是子項的先後順序。`,
      );
      addTextQuestion(
        "last-child-alt",
        promptFamilies.lastChild[1](node),
        getNode(book, node.children[node.children.length - 1]).title,
        childTitles,
        source,
        `這題考的是子項的先後順序。`,
      );
    }
  });

  const totalQuestionsBeforeShuffle = questions.length;
  const shuffled = shuffle(questions, rng);
  const finalQuestions = [];
  const finalSeen = new Set();
  for (const question of shuffled) {
    const signature = `${question.kind}::${question.prompt}::${question.choices.join("|")}::${question.answer}`;
    if (!finalSeen.has(signature)) {
      finalSeen.add(signature);
      finalQuestions.push(question);
    }
    if (finalQuestions.length >= QUESTION_LIMIT) {
      break;
    }
  }

  if (finalQuestions.length < QUESTION_LIMIT) {
    const additional = shuffle(questions, mulberry32(hashString(`${book.id}:fallback`)));
    for (const question of additional) {
      const signature = `${question.kind}::${question.prompt}::${question.choices.join("|")}::${question.answer}`;
      if (!finalSeen.has(signature)) {
        finalSeen.add(signature);
        finalQuestions.push(question);
      }
      if (finalQuestions.length >= QUESTION_LIMIT) {
        break;
      }
    }
  }

  if (finalQuestions.length < QUESTION_LIMIT) {
    throw new Error(`Question bank for ${book.name} only produced ${finalQuestions.length} unique questions (from ${totalQuestionsBeforeShuffle} candidates).`);
  }

  return shuffle(finalQuestions, rng);
}

function getBookBestScores() {
  return books.map((book) => ({
    book,
    best: loadBestScore(book.id),
  }));
}

function renderHeroStats() {
  const bestScores = getBookBestScores();
  const completedBooks = bestScores.filter((entry) => entry.best > 0).length;
  const bestOverall = bestScores.reduce((max, entry) => Math.max(max, entry.best), 0);

  elements.bookCount.textContent = String(books.length);
  elements.questionPerBook.textContent = String(QUESTION_LIMIT);
  elements.completedBooks.textContent = String(completedBooks);
  elements.bestOverall.textContent = String(bestOverall);
}

function renderBookGrid() {
  const filter = state.filter.trim().toLowerCase();
  const bestMap = new Map(getBookBestScores().map((entry) => [entry.book.id, entry.best]));

  elements.bookGrid.innerHTML = "";
  books
    .filter((book) => !filter || book.name.toLowerCase().includes(filter))
    .forEach((book) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "book-card";
      if (book.id === state.selectedBookId) {
        button.classList.add("is-selected");
      }
      button.addEventListener("click", () => startQuiz(book.id));

      const top = document.createElement("div");
      top.className = "book-card__top";

      const order = document.createElement("span");
      order.className = "book-card__order";
      order.textContent = padded(book.order);

      const best = document.createElement("span");
      best.className = "book-card__best";
      best.textContent = bestMap.get(book.id) > 0 ? `最佳 ${bestMap.get(book.id)}/50` : "尚未挑戰";

      top.append(order, best);

      const title = document.createElement("h3");
      title.textContent = book.name;

      const meta = document.createElement("p");
      meta.className = "book-card__meta";
      meta.textContent = `${book.totalNodes} 個綱目節點 · 50 題`;

      const cta = document.createElement("span");
      cta.className = "book-card__cta";
      cta.textContent = "開始";

      button.append(top, title, meta, cta);
      elements.bookGrid.appendChild(button);
    });
}

function showLibrary() {
  elements.libraryPanel.hidden = false;
  elements.quizPanel.hidden = true;
  elements.summaryPanel.hidden = true;
}

function showQuiz() {
  elements.libraryPanel.hidden = true;
  elements.quizPanel.hidden = false;
  elements.summaryPanel.hidden = true;
}

function showSummary() {
  elements.libraryPanel.hidden = true;
  elements.quizPanel.hidden = true;
  elements.summaryPanel.hidden = false;
}

function renderQuestion() {
  const { quiz } = state;
  if (!quiz) {
    return;
  }

  const total = quiz.questions.length;
  const currentNumber = quiz.index + 1;
  const question = quiz.questions[quiz.index];
  const book = quiz.book;

  elements.sectionTag.textContent = `第 ${currentNumber} 題 · ${book.name}`;
  elements.questionTitle.textContent = question.prompt;
  elements.questionPrompt.textContent = `官方依據：${question.source}`;
  elements.scoreCount.textContent = String(quiz.score);
  elements.questionCount.textContent = String(total);
  elements.progressFill.style.width = `${(currentNumber / total) * 100}%`;
  elements.progressText.textContent = `第 ${currentNumber} / ${total} 題`;
  elements.progressPercent.textContent = `${Math.round((currentNumber / total) * 100)}%`;
  elements.feedback.hidden = true;
  elements.nextButton.disabled = true;
  elements.nextButton.textContent = quiz.index === total - 1 ? "看結果" : "下一題";

  elements.answers.innerHTML = "";
  question.choices.forEach((choice, choiceIndex) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "answer-button";
    button.textContent = choice;
    button.addEventListener("click", () => chooseAnswer(choiceIndex));
    elements.answers.appendChild(button);
  });
}

function getQuizButtons() {
  return Array.from(elements.answers.querySelectorAll(".answer-button"));
}

function chooseAnswer(choiceIndex) {
  const { quiz } = state;
  if (!quiz || quiz.answered) {
    return;
  }

  const question = quiz.questions[quiz.index];
  const isCorrect = choiceIndex === question.answer;

  quiz.answered = true;
  quiz.responses[quiz.index] = {
    selected: choiceIndex,
    correct: isCorrect,
  };

  if (isCorrect) {
    quiz.score += 1;
  }

  const buttons = getQuizButtons();
  buttons.forEach((button, index) => {
    button.disabled = true;
    if (index === question.answer) {
      button.classList.add("is-correct");
    }
    if (index === choiceIndex && choiceIndex !== question.answer) {
      button.classList.add("is-selected", "is-wrong");
    }
    if (index === choiceIndex && choiceIndex === question.answer) {
      button.classList.add("is-selected");
    }
  });

  elements.feedback.hidden = false;
  elements.feedbackState.textContent = isCorrect ? "答對了" : "需要回顧";
  elements.feedbackSource.textContent = `來源：${question.source}`;
  elements.feedbackText.textContent = isCorrect
    ? question.explain
    : `${question.explain} 正確答案是：${question.choices[question.answer]}。`;
  elements.scoreCount.textContent = String(quiz.score);
  elements.nextButton.disabled = false;

  const bestBefore = loadBestScore(quiz.book.id);
  if (quiz.index === quiz.questions.length - 1) {
    updateBestScoreAfterQuiz(quiz.book.id, quiz.score, bestBefore);
  }
}

function updateBestScoreAfterQuiz(bookId, score, previousBest) {
  if (score > previousBest) {
    saveBestScore(bookId, score);
    renderHeroStats();
    renderBookGrid();
  }
}

function goToNextQuestion() {
  const { quiz } = state;
  if (!quiz || !quiz.answered) {
    return;
  }

  if (quiz.index === quiz.questions.length - 1) {
    finishQuiz();
    return;
  }

  quiz.index += 1;
  quiz.answered = false;
  renderQuestion();
}

function finishQuiz() {
  const { quiz } = state;
  if (!quiz) {
    return;
  }

  const total = quiz.questions.length;
  const score = quiz.score;
  const wrongResponses = quiz.responses
    .map((response, index) => ({ response, question: quiz.questions[index], index }))
    .filter(({ response }) => !response?.correct);

  updateBestScoreAfterQuiz(quiz.book.id, score, loadBestScore(quiz.book.id));
  const best = loadBestScore(quiz.book.id);

  elements.summaryTitle.textContent = `${quiz.book.name} · 結果回顧`;
  elements.finalScore.textContent = `${score}/${total}`;
  elements.finalPercent.textContent = `${Math.round((score / total) * 100)}%`;
  elements.finalCorrect.textContent = String(score);
  elements.finalWrong.textContent = String(total - score);
  elements.finalBest.textContent = String(best);

  if (wrongResponses.length === 0) {
    elements.reviewLead.textContent = "全對！這一輪沒有錯題，官方綱目掌握得很穩。";
  } else {
    const sections = unique(wrongResponses.map(({ question }) => question.source.split("｜")[0])).slice(0, 4);
    elements.reviewLead.textContent = `建議回顧：${sections.join("、")}。每題都附了官方依據，方便直接核對。`;
  }

  elements.reviewList.innerHTML = "";
  if (wrongResponses.length === 0) {
    const empty = document.createElement("div");
    empty.className = "review-empty";
    empty.textContent = "沒有錯題，恭喜你通過這卷的恢復本綱目挑戰。";
    elements.reviewList.appendChild(empty);
  } else {
    wrongResponses.forEach(({ question, response, index }) => {
      const item = document.createElement("article");
      item.className = "review-item";

      const top = document.createElement("div");
      top.className = "review-item__top";

      const left = document.createElement("span");
      left.textContent = `第 ${index + 1} 題 · ${quiz.book.name}`;

      const right = document.createElement("span");
      right.textContent = question.source;

      top.append(left, right);

      const prompt = document.createElement("p");
      prompt.className = "review-item__question";
      prompt.textContent = question.prompt;

      const answer = document.createElement("p");
      answer.className = "review-item__answer";
      answer.textContent = `你選了「${question.choices[response.selected]}」，正確答案是「${question.choices[question.answer]}」。`;

      item.append(top, prompt, answer);
      elements.reviewList.appendChild(item);
    });
  }

  showSummary();
}

function startQuiz(bookId) {
  const book = bookById.get(bookId);
  if (!book) {
    return;
  }

  state.selectedBookId = bookId;
  saveSelectedBookId(bookId);
  state.quiz = {
    book,
    questions: buildQuestionBank(book),
    index: 0,
    score: 0,
    answered: false,
    responses: Array.from({ length: QUESTION_LIMIT }, () => null),
  };

  renderHeroStats();
  renderBookGrid();
  showQuiz();
  renderQuestion();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function restartQuiz() {
  if (!state.quiz) {
    return;
  }
  startQuiz(state.quiz.book.id);
}

function returnToLibrary() {
  state.quiz = null;
  showLibrary();
  renderBookGrid();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function bindEvents() {
  elements.bookFilter.addEventListener("input", (event) => {
    state.filter = event.target.value;
    renderBookGrid();
  });

  elements.clearFilterButton.addEventListener("click", () => {
    state.filter = "";
    elements.bookFilter.value = "";
    renderBookGrid();
    elements.bookFilter.focus();
  });

  elements.backButton.addEventListener("click", returnToLibrary);
  elements.chooseAnotherButton.addEventListener("click", returnToLibrary);
  elements.restartButton.addEventListener("click", restartQuiz);
  elements.playAgainButton.addEventListener("click", restartQuiz);
  elements.nextButton.addEventListener("click", goToNextQuestion);

  document.addEventListener("keydown", (event) => {
    if (elements.libraryPanel.hidden === false) {
      return;
    }

    if (event.key >= "1" && event.key <= "4" && state.quiz && !state.quiz.answered) {
      chooseAnswer(Number(event.key) - 1);
    }

    if (event.key === "Enter") {
      goToNextQuestion();
    }
  });
}

function init() {
  renderHeroStats();
  renderBookGrid();
  bindEvents();
  showLibrary();

  const preferredBook = bookById.get(state.selectedBookId) || books[0];
  state.selectedBookId = preferredBook.id;
  saveSelectedBookId(preferredBook.id);
}

init();

window.__NT_QUIZ__ = {
  books,
  buildQuestionBank,
  state,
};
