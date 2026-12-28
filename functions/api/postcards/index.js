import worker from "../../../src/postcard-worker.mjs";

export function onRequest({ request, env, waitUntil }) {
  return worker.fetch(request, env, { waitUntil });
}
