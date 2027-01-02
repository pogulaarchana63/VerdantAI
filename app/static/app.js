const imageInput = document.querySelector("#image");
const preview = document.querySelector("#preview");
let previewUrl;

// Prefill an editable question when arriving from the reference library.
const referenceParams = new URLSearchParams(window.location.search);
if (referenceParams.has('referenceCrop') && referenceParams.has('referenceCondition')) {
  const crop = referenceParams.get('referenceCrop').trim().slice(0, 80);
  const condition = referenceParams.get('referenceCondition').trim().slice(0, 100);
  const question = document.querySelector('#question');
  if (crop && condition && question && !question.value) {
    question.value = 'What should I know about ' + condition + ' in ' + crop
      + '? What symptoms should I check and when should I consult a local agricultural expert?';
  }
}

const farmSelect = document.querySelector('#scan-farm');
for (const farm of window.VerdantStore.read().farms) {
  const option = document.createElement('option');
  option.value = farm.id;
  option.textContent = `${farm.name} · ${farm.crop}`;
  farmSelect.append(option);
}

const cameraStart = document.querySelector("#camera-start");
const cameraStop = document.querySelector("#camera-stop");
const cameraCapture = document.querySelector("#camera-capture");
const cameraView = document.querySelector("#camera-view");
const cameraStatus = document.querySelector("#camera-status");
let cameraStream;
let cameraRequest = 0;

const cameraFile = document.querySelector("#camera-file");
document.querySelector("#camera-device").addEventListener("click", () => cameraFile.click());
cameraFile.addEventListener("change", () => {
  if (!cameraFile.files.length) return;
  imageInput.files = cameraFile.files;
  imageInput.dispatchEvent(new Event("change"));
  closeCamera();
  cameraStatus.textContent = "Photo selected. Select Analyze Plant to continue.";
});

function closeCamera() {
  cameraRequest++;
  if (cameraStream) cameraStream.getTracks().forEach(track => track.stop());
  cameraStream = undefined;
  cameraView.srcObject = null;
  cameraView.hidden = true;
  cameraStop.hidden = true;
  cameraCapture.hidden = true;
  cameraStart.disabled = false;
}

cameraStart.addEventListener("click", async () => {
  if (!navigator.mediaDevices?.getUserMedia) {
    cameraStatus.textContent = "Camera unavailable in this browser. Please choose an image instead.";
    return;
  }
  const request = ++cameraRequest;
  cameraStart.disabled = true;
  cameraStatus.textContent = "Waiting for camera permission…";
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
    if (request !== cameraRequest) {
      stream.getTracks().forEach(track => track.stop());
      return;
    }
    cameraStream = stream;
    cameraView.srcObject = stream;
    cameraView.hidden = false;
    cameraStop.hidden = false;
    cameraCapture.hidden = false;
    cameraStatus.textContent = "Position the leaf in the camera view.";
  } catch {
    if (request !== cameraRequest) return;
    closeCamera();
    cameraStatus.textContent = "Camera could not be opened. Allow camera access in your browser or choose an image.";
  }
});

cameraStop.addEventListener("click", () => {
  closeCamera();
  cameraStatus.textContent = "Camera closed.";
});

cameraCapture.addEventListener("click", () => {
  if (!cameraView.videoWidth || !cameraView.videoHeight) {
    cameraStatus.textContent = "Camera is still starting. Please try again.";
    return;
  }
  const canvas = document.createElement("canvas");
  canvas.width = cameraView.videoWidth;
  canvas.height = cameraView.videoHeight;
  canvas.getContext("2d").drawImage(cameraView, 0, 0);
  canvas.toBlob(blob => {
    if (!blob) {
      cameraStatus.textContent = "Could not capture the photo. Please try again.";
      return;
    }
    try {
      const files = new DataTransfer();
      files.items.add(new File([blob], "plant-photo.jpg", { type: "image/jpeg" }));
      imageInput.files = files.files;
      imageInput.dispatchEvent(new Event("change"));
      closeCamera();
      cameraStatus.textContent = "Photo captured. Select Analyze Plant to continue.";
    } catch {
      cameraStatus.textContent = "This browser could not attach the photo. Please choose an image instead.";
    }
  }, "image/jpeg", 0.9);
});

window.addEventListener("pagehide", closeCamera);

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
    const best = data.predictions[0];
    if (best) {
      results.append(window.VerdantGuidance.panel(best.label));
      if (document.querySelector('#save-scan').checked) {
        const saved = window.VerdantStore.read();
        saved.scans.push({ id: window.VerdantStore.id(), date: new Date().toISOString(), label: best.label, confidence: best.confidence, farmId: farmSelect.value });
        status.textContent += window.VerdantStore.write(saved) ? ' Scan saved on this device.' : ' Browser storage was unavailable; scan was not saved.';
      }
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
  const sources = document.querySelector("#answer-sources");
  sources.replaceChildren();
  const button = event.currentTarget.querySelector('button[type="submit"]');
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
    for (const reference of data.references || []) {
      const link = document.createElement("a");
      link.href = reference.url;
      link.textContent = reference.name;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      sources.append(link, document.createElement("br"));
    }
    document.dispatchEvent(new CustomEvent("verdant:answer", { detail: data.answer }));
  } catch (error) {
    answer.textContent = error.message;
  } finally {
    button.disabled = false;
  }
});
