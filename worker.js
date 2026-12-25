// מריץ את זיהוי התמונה ברקע, כדי שהמסך לא ייתקע.
import { detect, count, rectify } from "./vision.js";

let img = null;
onmessage = ({ data: { id, op, args } }) => {
  try {
    let result, move = [];
    if (op === "load") { img = args; result = true; }
    if (op === "detect") result = detect(img.data, img.width, img.height);
    if (op === "count") result = count(img.data, img.width, img.height, args.quad);
    if (op === "rectify") { result = rectify(img.data, img.width, img.height, args.quad, args.rows, args.cols); move = [result.data.buffer]; }
    if (op === "drop") img = null;
    postMessage({ id, result }, move);
  } catch (e) { postMessage({ id, error: String(e?.message || e) }); }
};
