export const shrinkImage = (
  src: string,
  maxWidth = 800,
  quality = 0.75,
): Promise<string> =>
  new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxWidth / img.width);
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext("2d");
      if (!ctx) return resolve(src);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL("image/jpeg", quality));
    };
    img.onerror = () => resolve(src);
    img.src = src;
  });

export const dataUrlToBlob = (dataUrl: string): Blob => {
  const [header, payload = ""] = dataUrl.split(",");
  const type = /^data:([^;]+)/.exec(header)?.[1] ?? "application/octet-stream";
  const binary = atob(payload);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type });
};

const loadImage = (file: File): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("تصویر قابل خواندن نیست."));
    };
    img.src = url;
  });

export const resizeImageFile = async (
  file: File,
  maxBytes = 280 * 1024,
): Promise<string> => {
  const img = await loadImage(file);
  const attempts = [
    { side: 1024, quality: 0.8 },
    { side: 900, quality: 0.65 },
    { side: 720, quality: 0.5 },
    { side: 560, quality: 0.4 },
  ];

  for (const { side, quality } of attempts) {
    const scale = Math.min(1, side / Math.max(img.width, img.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("پردازش تصویر در این مرورگر ممکن نیست.");
    context.drawImage(img, 0, 0, canvas.width, canvas.height);

    const dataUrl = canvas.toDataURL("image/jpeg", quality);
    if (dataUrlToBlob(dataUrl).size <= maxBytes) return dataUrl;
  }
  throw new Error("حجم تصویر زیاد است. تصویر کوچک‌تری انتخاب کنید.");
};
