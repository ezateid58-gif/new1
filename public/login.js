const loginTab = document.querySelector("#loginTab");
const registerTab = document.querySelector("#registerTab");
const nameField = document.querySelector("#nameField");
const nameInput = document.querySelector("#nameInput");
const emailInput = document.querySelector("#emailInput");
const passwordInput = document.querySelector("#passwordInput");
const loginOptions = document.querySelector("#loginOptions");
const authSubmit = document.querySelector("#authSubmit");
const formMessage = document.querySelector("#formMessage");
const resendButton = document.querySelector("#resendButton");
let mode = "login";
let emailVerificationRequired = false;
passwordInput.minLength = 8;

function showMessage(message, success = false) {
  formMessage.textContent = message;
  formMessage.classList.toggle("success", success);
}

function setMode(nextMode) {
  mode = nextMode;
  const registering = mode === "register";
  loginTab.classList.toggle("active", !registering);
  registerTab.classList.toggle("active", registering);
  nameField.hidden = !registering;
  nameInput.required = registering;
  passwordInput.autocomplete = registering ? "new-password" : "current-password";
  loginOptions.hidden = registering;
  document.querySelector("#authTitle").textContent = registering ? "إنشاء حساب" : "تسجيل الدخول";
  document.querySelector("#authDescription").textContent = registering
    ? `أنشئ حسابًا واحفظ كتبك وتقدمك القرائي.${emailVerificationRequired ? " ستحتاج إلى تأكيد بريدك الإلكتروني." : ""}`
    : "ادخل إلى مكتبتك وتابع رحلتك القرائية.";
  authSubmit.firstChild.textContent = registering ? "إنشاء حساب " : "دخول ";
  showMessage("");
  resendButton.hidden = true;
}

loginTab.addEventListener("click", () => setMode("login"));
registerTab.addEventListener("click", () => setMode("register"));

document.querySelector("#showPassword").addEventListener("click", event => {
  const visible = passwordInput.type === "text";
  passwordInput.type = visible ? "password" : "text";
  event.currentTarget.textContent = visible ? "إظهار" : "إخفاء";
});

document.querySelector("#authForm").addEventListener("submit", async event => {
  event.preventDefault();
  showMessage("");
  resendButton.hidden = true;
  authSubmit.disabled = true;
  authSubmit.firstChild.textContent = "جارٍ التنفيذ ";

  const submittedMode = mode;
  const payload = {
    email: emailInput.value.trim(),
    password: passwordInput.value
  };
  if (submittedMode === "register") payload.name = nameInput.value.trim();

  try {
    const response = await fetch(`/api/auth/${submittedMode}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    const data = await response.json();
    if (!response.ok) {
      if (data.code === "EMAIL_NOT_VERIFIED" || (submittedMode === "register" && [409, 503].includes(response.status))) {
        resendButton.hidden = false;
      }
      throw new Error(data.error || "تعذر تنفيذ الطلب");
    }
    if (data.verification_required) {
      setMode("login");
      showMessage("أنشأنا حسابك وأرسلنا رابط التأكيد إلى بريدك. افتحي الرسالة لتفعيل الحساب.", true);
      resendButton.hidden = false;
      return;
    }
    window.location.href = "/";
  } catch (error) {
    showMessage(error.message);
  } finally {
    authSubmit.disabled = false;
    authSubmit.firstChild.textContent = mode === "register" ? "إنشاء حساب " : "دخول ";
  }
});

resendButton.addEventListener("click", async () => {
  showMessage("");
  resendButton.disabled = true;
  try {
    const response = await fetch("/api/auth/resend-verification", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: emailInput.value.trim() })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "تعذر إرسال الرسالة");
    showMessage("لو كان الحساب غير مؤكّد، ستصلك رسالة جديدة قريبًا.", true);
  } catch (error) {
    showMessage(error.message);
  } finally {
    resendButton.disabled = false;
  }
});

const query = new URLSearchParams(window.location.search);
if (query.get("verified") === "1") {
  showMessage("تم تأكيد بريدك الإلكتروني. سجّلي الدخول للمتابعة.", true);
} else if (query.get("verification") === "expired") {
  showMessage("انتهت صلاحية رابط التأكيد. يمكنك تسجيل الدخول الآن أو إنشاء حساب جديد.");
}

fetch("/api/config")
  .then(response => response.json())
  .then(config => {
    emailVerificationRequired = config.email_verification_required === true;
    if (mode === "register") setMode("register");
  })
  .catch(error => console.error("Could not load registration settings", error));
