import worker from "../../../src/postcard-worker.mjs";

export function onRequest({ request, env }) {
  return worker.fetch(request, env);
}
