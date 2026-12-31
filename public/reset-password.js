const form = document.querySelector("#resetForm");
const button = document.querySelector("#submitButton");
const message = document.querySelector("#formMessage");
const token = new URLSearchParams(window.location.search).get("token") || "";
if (token) window.history.replaceState(null, "", "/reset-password");

form.addEventListener("submit", async event => {
  event.preventDefault();
  const password = document.querySelector("#passwordInput").value;
  if (password !== document.querySelector("#confirmPasswordInput").value) {
    message.textContent = "كلمتا المرور غير متطابقتين.";
    message.classList.remove("success");
    return;
  }
  if (!token) {
    message.textContent = "رابط الاستعادة غير مكتمل. اطلبي رابطًا جديدًا.";
    return;
  }
  button.disabled = true;
  message.textContent = "";
  message.classList.remove("success");
  try {
    const response = await fetch("/api/auth/password-reset", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, password })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "تعذر تغيير كلمة المرور.");
    message.textContent = "تم تغيير كلمة المرور. يمكنك تسجيل الدخول الآن.";
    message.classList.add("success");
    window.setTimeout(() => { window.location.href = "/login"; }, 1200);
  } catch (error) {
    message.textContent = error.message;
  } finally {
    button.disabled = false;
  }
});

if (!token) message.textContent = "رابط الاستعادة غير مكتمل. اطلبي رابطًا جديدًا.";
