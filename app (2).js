
"use strict";

/* =========================================
   TEACHER HELPER AI
   Complete application JavaScript
========================================= */

const $ = (id) => document.getElementById(id);

const KEY_NAME = "th_gemini_key_session";
const LIB_NAME = "teacher_helper_library_v1";

const GEMINI_MODEL = "gemini-3.5-flash-lite";
const MAX_RETRIES = 4;

let currentTest = "";
let currentLesson = "";
let toastTimer = null;

/* =========================================
   UMUMIY YORDAMCHI FUNKSIYALAR
========================================= */

function toast(message) {
  const el = $("toast");

  if (!el) {
    console.log(message);
    return;
  }

  el.textContent = message;
  el.classList.add("show");

  clearTimeout(toastTimer);

  toastTimer = setTimeout(() => {
    el.classList.remove("show");
  }, 3500);
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function safeText(value) {
  return String(value ?? "");
}

function escapeHTML(value) {
  return safeText(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[char]));
}

function setBusy(button, busy, originalText) {
  if (!button) return;

  button.disabled = busy;

  if (busy) {
    button.textContent = "⏳ Tayyorlanmoqda...";
  } else {
    button.textContent = originalText;
  }
}

/* =========================================
   KUTUBXONA
========================================= */

function getLibrary() {
  try {
    const data = JSON.parse(
      localStorage.getItem(LIB_NAME) || "[]"
    );

    return Array.isArray(data) ? data : [];

  } catch (error) {
    console.error("Library error:", error);
    return [];
  }
}

function setLibrary(items) {
  try {
    localStorage.setItem(
      LIB_NAME,
      JSON.stringify(items)
    );

    renderLibrary();
    renderRecent();

  } catch (error) {
    console.error(error);

    toast(
      "Saqlashda xatolik. Brauzer xotirasi to‘lgan bo‘lishi mumkin."
    );
  }
}

function saveItem(type, title, content) {
  const items = getLibrary();

  const item = {
    id:
      Date.now().toString(36) +
      Math.random().toString(36).slice(2, 8),

    type,
    title: safeText(title),
    content: safeText(content),
    created: new Date().toISOString()
  };

  items.unshift(item);

  setLibrary(items);
}

/* =========================================
   SAHIFALAR VA NAVIGATSIYA
========================================= */

function showPage(page) {
  document.querySelectorAll(".page").forEach(el => {
    el.classList.remove("active");
  });

  const target = $("page-" + page);

  if (target) {
    target.classList.add("active");
  }

  document.querySelectorAll(".nav-item").forEach(el => {
    el.classList.toggle(
      "active",
      el.dataset.page === page
    );
  });

  const titles = {
    home: "Bosh sahifa",
    tests: "AI test yaratish",
    lessons: "Dars materiallari",
    library: "Mening kutubxonam",
    settings: "Sozlamalar"
  };

  if ($("pageTitle")) {
    $("pageTitle").textContent =
      titles[page] || "Teacher Helper";
  }

  $("sidebar")?.classList.remove("open");

  if (page === "library") {
    renderLibrary();
  }
}

document.querySelectorAll("[data-page]").forEach(button => {
  button.addEventListener("click", () => {
    showPage(button.dataset.page);
  });
});

document.querySelectorAll("[data-goto]").forEach(button => {
  button.addEventListener("click", () => {
    showPage(button.dataset.goto);
  });
});

$("mobileMenu")?.addEventListener("click", () => {
  $("sidebar")?.classList.toggle("open");
});

/* =========================================
   GEMINI API KALITI
========================================= */

function getApiKey() {
  return sessionStorage.getItem(KEY_NAME) || "";
}

function updateKeyStatus() {
  const connected = Boolean(getApiKey());

  if ($("aiStatus")) {
    $("aiStatus").textContent = connected
      ? "AI tayyor"
      : "AI ulanmagan";

    $("aiStatus").parentElement?.classList.toggle(
      "ready",
      connected
    );
  }

  if ($("keyBadge")) {
    $("keyBadge").textContent = connected
      ? "Ulangan"
      : "Ulanmagan";

    $("keyBadge").classList.toggle(
      "on",
      connected
    );
  }
}

$("saveKey")?.addEventListener("click", () => {
  const input = $("apiKeyInput");
  const value = input?.value.trim() || "";

  if (!value) {
    toast("Gemini API kalitini kiriting.");
    return;
  }

  if (value.length < 20) {
    toast("API kaliti juda qisqa ko‘rinmoqda.");
    return;
  }

  sessionStorage.setItem(KEY_NAME, value);

  if (input) {
    input.value = "";
  }

  updateKeyStatus();

  toast("API kaliti muvaffaqiyatli saqlandi.");
});

$("removeKey")?.addEventListener("click", () => {
  sessionStorage.removeItem(KEY_NAME);

  if ($("apiKeyInput")) {
    $("apiKeyInput").value = "";
  }

  updateKeyStatus();

  toast("API kaliti o‘chirildi.");
});

/* =========================================
   GEMINI API SO‘ROVI
========================================= */

async function gemini(prompt) {
  const apiKey = getApiKey();

  if (!apiKey) {
    showPage("settings");

    throw new Error(
      "Avval Sozlamalar bo‘limidan Gemini API kalitini ulang."
    );
  }

  if (!navigator.onLine) {
    throw new Error(
      "Internet aloqasi yo‘q. Internetni tekshiring."
    );
  }

  const url =
    `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=` +
    encodeURIComponent(apiKey);

  const payload = {
    contents: [
      {
        role: "user",
        parts: [
          {
            text: prompt
          }
        ]
      }
    ],

    generationConfig: {
      temperature: 0.7,
      topP: 0.9,
      maxOutputTokens: 8192
    }
  };

  let lastError = null;

  for (
    let attempt = 0;
    attempt <= MAX_RETRIES;
    attempt++
  ) {
    let response;

    try {
      response = await fetch(url, {
        method: "POST",

        headers: {
          "Content-Type": "application/json"
        },

        body: JSON.stringify(payload)
      });

    } catch (error) {
      lastError = error;

      if (attempt === MAX_RETRIES) {
        throw new Error(
          "Gemini serveriga ulanib bo‘lmadi. Internetni tekshiring va qayta urinib ko‘ring."
        );
      }

      const delay = Math.min(
        2000 * Math.pow(2, attempt),
        16000
      );

      toast(
        `Ulanish xatosi. ${Math.ceil(delay / 1000)} soniyadan keyin qayta uriniladi.`
      );

      await sleep(delay);
      continue;
    }

    let data;

    try {
      data = await response.json();

    } catch (error) {
      throw new Error(
        "Gemini serveridan noto‘g‘ri javob olindi."
      );
    }

    if (response.ok) {
      const candidate = data?.candidates?.[0];

      const result = candidate?.content?.parts
        ?.map(part => part.text || "")
        .join("\n")
        .trim();

      if (result) {
        return result;
      }

      const blockReason =
        candidate?.finishReason ||
        data?.promptFeedback?.blockReason;

      if (blockReason) {
        throw new Error(
          "AI so‘rovni qaytara olmadi. Sabab: " +
          blockReason
        );
      }

      throw new Error(
        "AI bo‘sh javob qaytardi. Qayta urinib ko‘ring."
      );
    }

    const status = response.status;

    const apiMessage =
      data?.error?.message ||
      "Noma'lum Gemini API xatosi.";

    const retryable = [
      429,
      500,
      502,
      503,
      504
    ].includes(status);

    if (!retryable) {
      if (status === 400) {
        throw new Error(
          "API so‘rovi noto‘g‘ri. Model yoki so‘rov parametrlarini tekshiring. " +
          apiMessage
        );
      }

      if (status === 401 || status === 403) {
        throw new Error(
          "API kaliti noto‘g‘ri yoki ushbu modeldan foydalanish ruxsati yo‘q. " +
          apiMessage
        );
      }

      if (status === 404) {
        throw new Error(
          "Gemini modeli topilmadi yoki API manzili noto‘g‘ri. " +
          apiMessage
        );
      }

      throw new Error(
        `API xatosi (${status}): ${apiMessage}`
      );
    }

    lastError = new Error(
      `API xatosi (${status}): ${apiMessage}`
    );

    if (attempt === MAX_RETRIES) {
      break;
    }

    const retryAfter = Number(
      response.headers.get("Retry-After")
    );

    const exponentialDelay = Math.min(
      2000 * Math.pow(2, attempt),
      16000
    );

    const delay = retryAfter > 0
      ? Math.max(exponentialDelay, retryAfter * 1000)
      : exponentialDelay;

    toast(
      `Gemini serveri band (${status}). ${Math.ceil(delay / 1000)} soniyadan keyin qayta uriniladi.`
    );

    await sleep(delay);
  }

  throw new Error(
    "Gemini serveri hozir juda band. " +
    "Bir necha marta qayta urinildi, ammo javob olinmadi. " +
    "Biroz kutib, yana urinib ko‘ring. " +
    (lastError?.message || "")
  );
}

/* =========================================
   TEST YARATISH
========================================= */

$("testForm")?.addEventListener(
  "submit",
  async event => {
    event.preventDefault();

    const subject =
      $("testSubject")?.value.trim() || "";

    const topic =
      $("testTopic")?.value.trim() || "";

    const level =
      $("testLevel")?.value || "O‘rta";

    const count = Number(
      $("testCount")?.value || 10
    );

    const extra =
      $("testExtra")?.value.trim() || "";

    const button = $("testSubmit");

    if (!subject || !topic) {
      toast("Fan va mavzuni to‘ldiring.");
      return;
    }

    if (
      !Number.isInteger(count) ||
      count < 1 ||
      count > 100
    ) {
      toast("Savollar soni 1 dan 100 gacha bo‘lishi kerak.");
      return;
    }

    const originalText = "✦ Test yaratish";

    setBusy(button, true, originalText);

    if ($("testOutput")) {
      $("testOutput").textContent =
        "⏳ AI test tayyorlamoqda. Iltimos, kuting...";
    }

    try {
      const prompt = `
Sen tajribali o‘qituvchi va professional test tuzuvchisan.

FAN: ${subject}
MAVZU: ${topic}
DARAJA: ${level}
SAVOLLAR SONI: ${count}
QO‘SHIMCHA TALAB: ${extra || "Standart test."}

O‘zbek tilida aynan ${count} ta sifatli test savoli yarat.

QAT'IY TALABLAR:

1. Har bir savolda A, B, C, D variantlari bo‘lsin.
2. Har bir savolda faqat bitta to‘g‘ri javob bo‘lsin.
3. Savollar bir-birini takrorlamasin.
4. Barcha savollar berilgan mavzuga mos bo‘lsin.
5. Darajaga mos murakkablikda bo‘lsin.
6. To‘g‘ri javoblarni A, B, C, D variantlariga muvozanatli taqsimla.
7. Javoblar kalitini barcha savollardan keyin ber.
8. Har bir savol uchun izoh yoz.
9. Noto‘g‘ri variantlar ham mantiqan ishonarli bo‘lsin.
10. Savollar aniq va tushunarli bo‘lsin.

FORMAT:

## TEST: ${topic}

### 1-savol
Savol matni

A) ...
B) ...
C) ...
D) ...

### 2-savol
...

## JAVOBLAR KALITI
1. B — izoh
2. A — izoh

Faqat tayyor testni chiqar.
`;

      currentTest = await gemini(prompt);

      if ($("testOutput")) {
        $("testOutput").textContent = currentTest;
      }

      saveItem(
        "test",
        subject + ": " + topic,
        currentTest
      );

      toast("Test yaratildi va kutubxonaga saqlandi.");

    } catch (error) {
      console.error("Test generation:", error);

      if ($("testOutput")) {
        $("testOutput").textContent =
          "XATOLIK:\n\n" + error.message;
      }

      toast(error.message);

    } finally {
      setBusy(button, false, originalText);
    }
  }
);

/* =========================================
   DARS MATERIALLARI YARATISH
========================================= */

$("lessonForm")?.addEventListener(
  "submit",
  async event => {
    event.preventDefault();

    const subject =
      $("lessonSubject")?.value.trim() || "";

    const topic =
      $("lessonTopic")?.value.trim() || "";

    const grade =
      $("lessonGrade")?.value.trim() || "";

    const duration =
      $("lessonDuration")?.value || "45 daqiqa";

    const extra =
      $("lessonExtra")?.value.trim() || "";

    const button = $("lessonSubmit");

    if (!subject || !topic) {
      toast("Fan va mavzuni to‘ldiring.");
      return;
    }

    const originalText =
      "✦ Dars materialini yaratish";

    setBusy(button, true, originalText);

    if ($("lessonOutput")) {
      $("lessonOutput").textContent =
        "⏳ Dars materiali tayyorlanmoqda...";
    }

    try {
      const prompt = `
Sen tajribali metodist, pedagog va professional o‘qituvchisan.

FAN: ${subject}
MAVZU: ${topic}
SINF: ${grade || "Ko‘rsatilmagan"}
DAVOMIYLIGI: ${duration}
QO‘SHIMCHA TALAB: ${extra || "Interaktiv metodlardan foydalan."}

O‘zbek tilida to‘liq va sifatli dars ishlanmasi tayyorla.

QUYIDAGI TUZILISHDAN FOYDALAN:

1. Dars mavzusi.
2. Darsning ta'limiy maqsadi.
3. Darsning tarbiyaviy maqsadi.
4. Darsning rivojlantiruvchi maqsadi.
5. Kerakli jihozlar.
6. Dars metodlari.
7. Dars bosqichlari va vaqt taqsimoti.
8. Mavzuning nazariy tushuntirishi.
9. Kamida 3 ta ishlangan misol.
10. Mustahkamlash uchun 5 ta mashq.
11. Interaktiv metodlar.
12. O‘quvchilar faoliyatini baholash mezonlari.
13. Uyga vazifa.
14. Dars yakuni va xulosa.

TALABLAR:

- Material o‘zbek tilida bo‘lsin.
- Tushuntirishlar sodda va aniq bo‘lsin.
- Misollar mavzuga mos bo‘lsin.
- Vaqt taqsimoti ${duration} davomiylikka mos bo‘lsin.
- Sinf yoshiga mos metodlardan foydalan.
- Amaliy va foydali material tayyorla.
- Keraksiz umumiy gaplarni yozma.

Faqat tayyor dars ishlanmasini chiqar.
`;

      currentLesson = await gemini(prompt);

      if ($("lessonOutput")) {
        $("lessonOutput").textContent = currentLesson;
      }

      saveItem(
        "lesson",
        subject + ": " + topic,
        currentLesson
      );

      toast(
        "Dars materiali yaratildi va kutubxonaga saqlandi."
      );

    } catch (error) {
      console.error("Lesson generation:", error);

      if ($("lessonOutput")) {
        $("lessonOutput").textContent =
          "XATOLIK:\n\n" + error.message;
      }

      toast(error.message);

    } finally {
      setBusy(button, false, originalText);
    }
  }
);

/* =========================================
   NUSXALASH
========================================= */

async function copyText(text) {
  if (!text) {
    toast("Nusxalash uchun matn yo‘q.");
    return;
  }

  try {
    if (
      navigator.clipboard &&
      window.isSecureContext
    ) {
      await navigator.clipboard.writeText(text);

    } else {
      const area = document.createElement("textarea");

      area.value = text;
      area.style.position = "fixed";
      area.style.opacity = "0";

      document.body.appendChild(area);

      area.focus();
      area.select();

      const success = document.execCommand("copy");

      area.remove();

      if (!success) {
        throw new Error("Copy failed");
      }
    }

    toast("Matn nusxalandi.");

  } catch (error) {
    console.error(error);
    toast("Nusxalash amalga oshmadi.");
  }
}

$("copyTest")?.addEventListener("click", () => {
  copyText(currentTest);
});

$("copyLesson")?.addEventListener("click", () => {
  copyText(currentLesson);
});

/* =========================================
   OXIRGI MATERIALAR
========================================= */

function renderRecent() {
  const container = $("recentList");

  if (!container) return;

  const items = getLibrary().slice(0, 3);

  if (!items.length) {
    container.innerHTML =
      '<div class="empty-state">Hozircha material yo‘q.</div>';

    return;
  }

  container.innerHTML = items.map(item => {
    const isTest = item.type === "test";

    return `
      <div class="recent-card">
        <div class="quick-icon ${isTest ? "purple" : "blue"}">
          ${isTest ? "▤" : "▧"}
        </div>

        <div>
          <b>${escapeHTML(item.title)}</b>
          <small>
            ${isTest ? "Test" : "Dars materiali"}
          </small>
        </div>
      </div>
    `;
  }).join("");
}

/* =========================================
   KUTUBXONANI CHIZISH
========================================= */

function renderLibrary() {
  const container = $("libraryList");

  if (!container) return;

  const query = (
    $("librarySearch")?.value || ""
  ).toLowerCase().trim();

  const items = getLibrary().filter(item => {
    const title = safeText(item.title).toLowerCase();
    const content = safeText(item.content).toLowerCase();

    return (
      title.includes(query) ||
      content.includes(query)
    );
  });

  if ($("libraryCount")) {
    $("libraryCount").textContent =
      items.length + " ta material";
  }

  if (!items.length) {
    container.innerHTML =
      '<div class="empty-state">Material topilmadi yoki kutubxona bo‘sh.</div>';

    return;
  }

  container.innerHTML = items.map(item => {
    const isTest = item.type === "test";

    return `
      <article class="library-item">

        <div class="quick-icon ${isTest ? "purple" : "blue"}">
          ${isTest ? "▤" : "▧"}
        </div>

        <div class="item-info">
          <b>${escapeHTML(item.title)}</b>

          <small>
            ${isTest ? "Test" : "Dars materiali"}
          </small>
        </div>

        <div class="item-actions">

          <button type="button"
            data-view="${escapeHTML(item.id)}">
            Ko‘rish
          </button>

          <button type="button"
            data-copy="${escapeHTML(item.id)}">
            Nusxalash
          </button>

          <button type="button"
            data-delete="${escapeHTML(item.id)}">
            O‘chirish
          </button>

        </div>

      </article>
    `;
  }).join("");
}

$("librarySearch")?.addEventListener(
  "input",
  renderLibrary
);

/* =========================================
   KUTUBXONA TUGMALARI
========================================= */

$("libraryList")?.addEventListener(
  "click",
  event => {
    const button = event.target.closest("button");

    if (!button) return;

    const items = getLibrary();

    const id =
      button.dataset.view ||
      button.dataset.copy ||
      button.dataset.delete;

    const item = items.find(x => x.id === id);

    if (!item) return;

    if (button.dataset.view !== undefined) {
      const isTest = item.type === "test";

      const page = isTest ? "tests" : "lessons";
      const output = isTest
        ? "testOutput"
        : "lessonOutput";

      showPage(page);

      if ($(output)) {
        $(output).textContent = item.content;
      }

      if (isTest) {
        currentTest = item.content;
      } else {
        currentLesson = item.content;
      }

    } else if (button.dataset.copy !== undefined) {
      copyText(item.content);

    } else if (button.dataset.delete !== undefined) {
      const confirmed = confirm(
        "Ushbu materialni o‘chirishni tasdiqlaysizmi?"
      );

      if (!confirmed) return;

      setLibrary(
        items.filter(x => x.id !== item.id)
      );

      toast("Material o‘chirildi.");
    }
  }
);

/* =========================================
   BARCHA MATERIALARNI O‘CHIRISH
========================================= */

$("clearLibrary")?.addEventListener(
  "click",
  () => {
    const confirmed = confirm(
      "Barcha materiallarni o‘chirishni tasdiqlaysizmi? Bu amalni qaytarib bo‘lmaydi."
    );

    if (!confirmed) return;

    localStorage.removeItem(LIB_NAME);

    renderLibrary();
    renderRecent();

    toast("Kutubxona tozalandi.");
  }
);

/* =========================================
   INTERNET HOLATI
========================================= */

window.addEventListener("offline", () => {
  toast("Internet aloqasi uzildi.");
});

window.addEventListener("online", () => {
  toast("Internet aloqasi tiklandi.");
});

/* =========================================
   BOSHLANG‘ICH HOLAT
========================================= */

function initializeApp() {
  updateKeyStatus();
  renderRecent();
  renderLibrary();

  console.log(
    "Teacher Helper AI ishga tushdi."
  );
}

initializeApp();
