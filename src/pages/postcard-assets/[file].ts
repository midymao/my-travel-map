import { packs } from "../../data/postcard-packs.mjs";
import type { APIRoute } from "astro";

export function getStaticPaths() {
  return packs.map(pack => ({ params: { file: pack.file }, props: { bytes: pack.bytes } }));
}

export const GET: APIRoute = ({ props }) => new Response(new Uint8Array(props.bytes), {
  headers: { "Content-Type": "application/octet-stream" },
});
