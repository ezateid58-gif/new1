const form = document.querySelector("#requestForm");
const button = document.querySelector("#submitButton");
const message = document.querySelector("#formMessage");

form.addEventListener("submit", async event => {
  event.preventDefault();
  button.disabled = true;
  message.textContent = "";
  message.classList.remove("success");
  try {
    const response = await fetch("/api/auth/password-reset-request", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: document.querySelector("#emailInput").value.trim() })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "تعذر إرسال رابط الاستعادة.");
    message.textContent = data.message;
    message.classList.add("success");
  } catch (error) {
    message.textContent = error.message;
  } finally {
    button.disabled = false;
  }
});
