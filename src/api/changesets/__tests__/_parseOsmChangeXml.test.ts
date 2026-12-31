import { describe, expect, it, vi } from "vitest";
import {
  createOsmChangeXml,
  getChangesetDiff,
  parseOsmChangeXml,
} from "../../..";
import { xmlParser } from "../../_xml";

describe("_parseOsmChangeXml", () => {
  it("round-trips tag text and literal references alongside real whitespace", () => {
    const tags = {
      inscription: "  Line &#10;\nCafé\t&#9;\r\n&#13;  ",
      "名前:ja": "東京 & <西> \"' &amp; &#xA; 🚲",
    };
    const node = {
      type: "node",
      id: -1,
      lat: -36,
      lon: 174,
      changeset: 123,
      timestamp: "",
      uid: 0,
      user: "",
      version: 0,
      tags,
    } as const;
    const changeset = { comment: "  Keep &#x0a; and &#10;\n" };
    const xml = createOsmChangeXml(
      123,
      { create: [node], modify: [], delete: [] },
      changeset
    );

    const parsed = parseOsmChangeXml(xml);
    expect(parsed.create[0].tags).toStrictEqual(tags);
    expect(parsed.changeset).toStrictEqual(changeset);
  });

  it("decodes local and downloaded change tags once", async () => {
    const xml = `<osmChange><modify><node id="42" version="2" lat="1" lon="2">
      <tag k="note&amp;#9;" v="&amp;#10; &#38;#xA; &#x26;amp;"/>
      <tag k="comment" v="a\tb\r\nc&#009;&#010;&#013;&#x9;&#xA;&#xD;&#x0a;&#x0d;"/>
      <tag k="name:&#x65e5;" v="&#60;Caf&#233;&#62;&#160;&#x1F6B2;"/>
    </node></modify></osmChange>`;

    const local = parseOsmChangeXml(xml);
    expect(local.modify[0].tags).toStrictEqual({
      "note&#9;": "&#10; &#xA; &amp;",
      comment: "a b c\t\n\r\t\n\r\n\r",
      "name:日": "<Café>\u00A0🚲",
    });

    const response = new Response(xml, {
      headers: { "Content-Type": "application/xml" },
    });
    const request = vi.spyOn(globalThis, "fetch").mockResolvedValue(response);
    try {
      expect(await getChangesetDiff(123)).toStrictEqual(local);
    } finally {
      request.mockRestore();
    }
  });

  it("decodes repeated quoted user names in large changesets", () => {
    const nickname = "Scout";
    const user = `Sam &quot;${nickname}&quot; Lee`;
    const nodes = Array.from(
      { length: 10000 },
      (_, index) =>
        `<node id="${index + 1}" version="2" lat="1" lon="2" user="  ${user}  "/>`
    );
    const xml = `<osmChange><modify>${nodes.join("")}</modify></osmChange>`;

    const { modify } = parseOsmChangeXml(xml);
    expect(modify.map((node) => node.user)).toStrictEqual(
      nodes.map(() => `Sam "${nickname}" Lee`)
    );
  });

  it("round-trips apostrophes and literal references in member roles", () => {
    const members = Array.from({ length: 1001 }, (_, index) => ({
      type: "node" as const,
      ref: index + 1,
      role: "driver's &#10;\n",
    }));
    const xml = createOsmChangeXml(123, {
      create: [],
      modify: [
        {
          type: "relation",
          id: 42,
          version: 1,
          changeset: 123,
          timestamp: "",
          uid: 0,
          user: "",
          members,
        },
      ],
      delete: [],
    });

    expect(parseOsmChangeXml(xml).modify[0]).toMatchObject({ members });
  });

  it("keeps typed text and CDATA whitespace in other XML responses", () => {
    const xml = `<response>
      <count> 42 </count>
      <message><![CDATA[  Café & tea  ]]></message>
    </response>`;
    expect(xmlParser.parse(xml)).toStrictEqual({
      response: [{ count: [42], message: ["  Café & tea  "] }],
    });
  });

  it("generates JSON from the XML", () => {
    const input = `
      <osmChange version="0.6" generator="osm-api-js">
        <changeset>
          <tag k="created_by" v="me"/>
          <tag k="comment" v="add café"/>
        </changeset>
        <create>
          <node id="-1" version="0" changeset="123" lat="-36" lon="174">
            <tag k="amenity" v="cafe"/>
            <tag k="name" v="Café Contigo"/>
          </node>
        </create>
        <modify>
          <way id="-2" version="0" changeset="123">
            <tag k="building" v="yes"/>
            <tag k="inscription" v="a&#10;b&#13;&#10;c"/>
            <tag k="surface" v="&lt; &amp; &quot; &apos; &gt; &#10; &#13; &#9;"/>
            <nd ref="10"/>
            <nd ref="11"/>
            <nd ref="12"/>
            <nd ref="13"/>
            <nd ref="10"/>
          </way>
        </modify>
        <delete if-unused="true"/>
      </osmChange>
    `;
    expect(parseOsmChangeXml(input)).toStrictEqual({
      changeset: { comment: "add café", created_by: "me" },
      create: [
        {
          changeset: 123,
          id: -1,
          lat: -36,
          lon: 174,
          tags: {
            amenity: "cafe",
            name: "Café Contigo",
          },
          timestamp: undefined,
          type: "node",
          uid: NaN,
          user: undefined,
          version: 0,
        },
      ],
      delete: [],
      modify: [
        {
          changeset: 123,
          id: -2,
          nodes: [10, 11, 12, 13, 10],
          tags: {
            building: "yes",
            inscription: "a\nb\r\nc",
            surface: "< & \" ' > \n \r \t",
          },
          timestamp: undefined,
          type: "way",
          uid: NaN,
          user: undefined,
          version: 0,
        },
      ],
    });
  });
});
