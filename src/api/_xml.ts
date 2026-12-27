import { type X2jOptions, XMLParser } from "fast-xml-parser";

const options = {
  ignoreAttributes: false,
  attributesGroupName: "$",
  attributeNamePrefix: "",
  isArray: (tagName) => tagName !== "$",
  attributeValueProcessor(_name, value) {
    return value
      .replaceAll(/&#(x9|9);/g, "\t")
      .replaceAll(/&#(xA|10);/g, "\n")
      .replaceAll(/&#(xD|13);/g, "\r");
  },
} satisfies X2jOptions;

/** @internal */
export const xmlParser = new XMLParser(options);

const entities: Record<string, string> = {
  amp: "&",
  apos: "'",
  gt: ">",
  lt: "<",
  quot: "\u0022",
};

function decodeReference(match: string, reference: string) {
  if (!reference.startsWith("#")) return entities[reference];

  const code = reference.startsWith("#x")
    ? Number.parseInt(reference.slice(2), 16)
    : Number(reference.slice(1));

  // Only expand legal XML 1.0 characters.
  if (
    code === 9 ||
    code === 10 ||
    code === 13 ||
    (code >= 0x20 && code <= 0xd7ff) ||
    (code >= 0xe000 && code <= 0xfffd) ||
    (code >= 0x10000 && code <= 0x10ffff)
  ) {
    return String.fromCodePoint(code);
  }
  return match;
}

/** @internal */
export const osmChangeParser = new XMLParser({
  ...options,
  trimValues: false,
  tagValueProcessor: (_name, value) => value.trim(),
  processEntities: {
    tagFilter: (name) => name !== "tag",
    // Object options in fast-xml-parser 4.5.7 have higher limits than true.
    maxExpansionDepth: 10,
    maxTotalExpansions: 1000,
  },
  attributeValueProcessor(name, value, path) {
    if (!path.endsWith(".tag")) {
      return options.attributeValueProcessor(name, value.trim());
    }

    // Normalize raw whitespace before expanding references once (XML 1.0
    // §§3.3.3, 4.1). In particular, &amp;#10; must stay literal &#10;.
    return value
      .replaceAll(/[\t\n\r]/g, " ")
      .replaceAll(
        /&(amp|apos|gt|lt|quot|#\d+|#x[\dA-Fa-f]+);/g,
        decodeReference
      );
  },
});
