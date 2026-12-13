import { answer } from "./engine.js";
onmessage = ({ data }) => {
  try {
    postMessage({ id: data.id, response: answer(data) });
  } catch (error) {
    postMessage({ id: data.id, error: error.message });
  }
};
