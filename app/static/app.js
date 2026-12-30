const imageInput = document.querySelector("#image");
const preview = document.querySelector("#preview");
let previewUrl;

imageInput.addEventListener("change", () => {
  if (previewUrl) URL.revokeObjectURL(previewUrl);

  const file = imageInput.files[0];
  if (!file) {
    preview.hidden = true;
    return;
  }

  previewUrl = URL.createObjectURL(file);
  preview.src = previewUrl;
  preview.hidden = false;
});

document.querySelector("#scan-form").addEventListener("submit", async (event) => {
  event.preventDefault();

  const file = imageInput.files[0];
  if (!file) return;

  const status = document.querySelector("#scan-status");
  const results = document.querySelector("#results");
  const button = event.currentTarget.querySelector("button");

  if (file.size > 8 * 1024 * 1024) {
    status.textContent = "Please choose an image smaller than 8 MB.";
    return;
  }

  status.textContent = "Analyzing plant image…";
  results.replaceChildren();
  button.disabled = true;

  const form = new FormData();
  form.append("image", file);

  try {
    const response = await fetch("/api/scan", {
      method: "POST",
      body: form
    });

    const data = await response.json();
    if (!response.ok) throw new Error(data.detail || "Scan failed.");

    status.textContent = data.notice;

    for (const prediction of data.predictions) {
      const row = document.createElement("div");
      row.className = "result";

      const label = prediction.label.replaceAll("_", " ");
      const confidence = (prediction.confidence * 100).toFixed(1);

      row.textContent = `${label} — ${confidence}%`;
      results.append(row);
    }
  } catch (error) {
    status.textContent = error.message;
  } finally {
    button.disabled = false;
  }
});

document.querySelector("#chat-form").addEventListener("submit", async (event) => {
  event.preventDefault();

  const answer = document.querySelector("#answer");
  const button = event.currentTarget.querySelector("button");
  button.disabled = true;
  answer.textContent = "Thinking…";

  try {
    const response = await fetch("/api/assistant", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        question: document.querySelector("#question").value,
        language: document.querySelector("#language").value
      })
    });

    const data = await response.json();
    if (!response.ok) throw new Error(data.detail || "Assistant unavailable.");

    answer.textContent = data.answer;
  } catch (error) {
    answer.textContent = error.message;
  } finally {
    button.disabled = false;
  }
});