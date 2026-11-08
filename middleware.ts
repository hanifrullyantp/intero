import { next, rewrite } from "@vercel/functions";

const HOST_3D = "3d.intero.id";

function pathFor3dApp(pathname: string): string {
  if (pathname.startsWith("/api/")) return pathname;
  if (pathname === "/" || pathname === "/3d" || pathname === "/3d/") return "/3d/index.html";
  if (/^\/(?:3d\/)?(?:s|v)\/[A-Za-z0-9_-]{6,64}\/?$/.test(pathname)) return "/3d/index.html";
  if (pathname === "/app" || pathname.startsWith("/app/")) return "/3d/index.html";
  if (/^\/(?:3d\/)?p\/[0-9a-f-]{36}\/?$/i.test(pathname)) return "/3d/index.html";
  if (
    pathname.startsWith("/assets/") ||
    pathname.startsWith("/icons/") ||
    pathname === "/manifest.json" ||
    pathname === "/sw.js"
  ) {
    return `/3d${pathname}`;
  }
  if (pathname.startsWith("/3d/assets/") || pathname.startsWith("/3d/icons/")) return pathname;
  return "/3d/index.html";
}

/** Vercel serves root index.html before vercel.json rewrites; route 3d.intero.id here. */
export default function middleware(request: Request) {
  const url = new URL(request.url);
  if (url.hostname.toLowerCase() !== HOST_3D) {
    return next();
  }
  return rewrite(new URL(pathFor3dApp(url.pathname), url));
}
