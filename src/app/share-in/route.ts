import { NextResponse, type NextRequest } from "next/server";

/**
 * "Share → MandalHisab" on the installed website. The service worker (public/sw.js) answers this
 * on the phone, so the picture never leaves it. Only if the worker isn't there yet does it reach
 * the server: the picture is ignored, and the page asks for it instead.
 */
export function POST(request: NextRequest) {
  return NextResponse.redirect(new URL("/personal/shared", request.url), 303);
}
