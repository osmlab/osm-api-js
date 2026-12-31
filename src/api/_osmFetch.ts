import { getAuthToken } from "../auth";
import { getConfig } from "../config";
import { xmlParser } from "./_xml";

/**
 * extra options that are passed to {@link fetch}. Use this to
 * customise HTTP headers or pass an {@link AbortSignal}.
 */
export type FetchOptions = Omit<RequestInit, "method" | "body">;

const toBase64 = (text: string): string => {
  if (typeof btoa === "undefined") {
    return Buffer.from(text, "binary").toString("base64");
  }
  return btoa(text);
};

/** @internal */
export async function osmFetch<T>(
  path: string,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  qsObject: Record<string, any> | undefined,
  fetchOptions: RequestInit | undefined,
  xmlResponseParser = xmlParser
): Promise<T> {
  const { apiUrl, authHeader, basicAuth, userAgent } = getConfig();

  const maybeBasicAuthHeader =
    basicAuth &&
    `Basic ${toBase64(`${basicAuth.username}:${basicAuth.password}`)}`;

  const maybeOAuth2Token = getAuthToken() && `Bearer ${getAuthToken()}`;

  let qs = new URLSearchParams(qsObject).toString();
  qs &&= `?${qs}`;

  const response = await fetch(`${apiUrl}/api${path}${qs}`, {
    ...fetchOptions,
    headers: {
      Authorization:
        authHeader || maybeBasicAuthHeader || maybeOAuth2Token || "",
      "User-Agent": userAgent,
      ...fetchOptions?.headers,
    },
  });

  const contentType = response.headers.get("Content-Type");

  if (!response.ok) {
    // some errors send an entire HTML page which is rather unhelpful, so skip those
    let body = contentType?.startsWith("text/html")
      ? ""
      : await response.text();

    body ||= `HTTP ${response.status} ${response.statusText}`.trim();

    throw new Error(`OSM API: ${body}`, { cause: response.status });
  }

  if (contentType?.startsWith("application/xml")) {
    const xml = await response.text();
    const json = await xmlResponseParser.parse(xml);
    return json as T;
  }

  if (contentType?.startsWith("application/json")) {
    return response.json();
  }

  // some other content type, but not an error
  // (e.g. plaintext when creating a changeset)
  return (await response.text()) as unknown as T;
}
