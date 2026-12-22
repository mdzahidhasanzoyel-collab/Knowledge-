/* READON ACCOUNT TYPE
   Writer / Reader / Other
   Existing registration form integration
*/
(function () {
  "use strict";

  const form = document.getElementById("publicRegistrationForm");
  if (!form) return;

  if (document.getElementById("publicRegisterAccountType")) return;

  const field = document.createElement("div");
  field.className = "registration-field full";
  field.innerHTML = `
    <label for="publicRegisterAccountType"
      data-bn="আপনার অ্যাকাউন্টের ধরন *"
      data-en="Account type *">
      আপনার অ্যাকাউন্টের ধরন *
    </label>

    <select
      id="publicRegisterAccountType"
      name="account_type"
      required
      style="
        width:100%;
        min-height:46px;
        padding:10px 12px;
        border:1px solid #d5e3d9;
        border-radius:9px;
        background:#fff;
        color:#18352a;
        font:inherit;
      ">
      <option value="" selected disabled>ধরন নির্বাচন করুন</option>
      <option value="writer">লেখক (Writer)</option>
      <option value="reader">পাঠক (Reader)</option>
      <option value="other">অন্যান্য (Other)</option>
    </select>
  `;

  const firstField = form.querySelector(".registration-field");
  if (firstField) {
    form.insertBefore(field, firstField);
  } else {
    form.prepend(field);
  }

  function updateAccountTypeLanguage() {
    const language =
      localStorage.getItem("knowledge_lang") === "en" ? "en" : "bn";

    const label = field.querySelector("label");
    const select = field.querySelector("select");

    label.textContent =
      language === "en" ? "Account type *" : "আপনার অ্যাকাউন্টের ধরন *";

    select.options[0].textContent =
      language === "en" ? "Select account type" : "ধরন নির্বাচন করুন";

    select.options[1].textContent =
      language === "en" ? "Writer" : "লেখক (Writer)";

    select.options[2].textContent =
      language === "en" ? "Reader" : "পাঠক (Reader)";

    select.options[3].textContent =
      language === "en" ? "Other" : "অন্যান্য (Other)";
  }

  updateAccountTypeLanguage();

  document.getElementById("langBtn")?.addEventListener(
    "click",
    () => setTimeout(updateAccountTypeLanguage, 50)
  );

  const originalFetch = window.fetch.bind(window);

  window.fetch = function (resource, options = {}) {
    const url = typeof resource === "string"
      ? resource
      : resource?.url || "";

    const method = String(options.method || "GET").toUpperCase();

    if (
      url.includes("/api/register") &&
      method === "POST" &&
      typeof options.body === "string"
    ) {
      try {
        const data = JSON.parse(options.body);
        const accountType =
          document.getElementById("publicRegisterAccountType")?.value || "";

        data.account_type = accountType;

        options = {
          ...options,
          body: JSON.stringify(data)
        };
      } catch (error) {
        console.error("Account type request error:", error);
      }
    }

    return originalFetch(resource, options);
  };

  form.addEventListener("submit", function (event) {
    const accountType =
      document.getElementById("publicRegisterAccountType")?.value || "";

    if (!accountType) {
      event.preventDefault();
      event.stopImmediatePropagation();

      const language =
        localStorage.getItem("knowledge_lang") === "en";

      alert(
        language
          ? "Please select your account type."
          : "আপনার অ্যাকাউন্টের ধরন নির্বাচন করুন।"
      );
    }
  }, true);

})();
