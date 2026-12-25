import type { APIRoute } from "astro";
import { publicIncidents } from "../components/RegistryData.ts";
import { publicRssResponse } from "../lib/public-rss.ts";

export const prerender = true;

export const GET: APIRoute = () => publicRssResponse(publicIncidents);
