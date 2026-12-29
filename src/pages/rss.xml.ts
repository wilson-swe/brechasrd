import type { APIRoute } from "astro";
import { incidents } from "../lib/incidents.ts";
import { publicRssResponse } from "../lib/public-rss.ts";

export const prerender = true;

export const GET: APIRoute = () => publicRssResponse(incidents);
