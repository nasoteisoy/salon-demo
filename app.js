(function () {
  const form = document.getElementById("appointment-form");
  const errorEl = document.getElementById("form-error");
  const thanks = document.getElementById("form-thanks");
  const again = document.getElementById("book-again");
  const dateInput = form.querySelector('input[name="date"]');

  const today = new Date();
  const iso = today.toISOString().slice(0, 10);
  dateInput.min = iso;

  function showError(message) {
    errorEl.hidden = false;
    errorEl.textContent = message;
  }

  function clearError() {
    errorEl.hidden = true;
    errorEl.textContent = "";
  }

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    clearError();

    const name = form.name.value.trim();
    const phone = form.phone.value.trim();
    const date = form.date.value;
    const time = form.time.value;
    const service = form.service.value;

    if (!name) return showError("Please enter your name.");
    if (!phone || !/^[\d\s()+.\-]{7,20}$/.test(phone)) {
      return showError("Please enter a valid phone number.");
    }
    if (!date) return showError("Please choose a preferred date.");
    if (!time) return showError("Please choose a preferred time.");
    if (!service) return showError("Please choose a service.");

    form.hidden = true;
    thanks.hidden = false;
    thanks.scrollIntoView({ behavior: "smooth", block: "center" });
  });

  again.addEventListener("click", function () {
    form.reset();
    form.hidden = false;
    thanks.hidden = true;
    clearError();
    form.name.focus();
  });
})();
