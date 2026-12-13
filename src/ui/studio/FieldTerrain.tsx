import { memo, useId } from "react";
import type { MapNode } from "@library/worldMap";
import { randomSource } from "./woodlandArt";

type Crop = NonNullable<MapNode["crop"]>;

const colors = {
  grain: {
    ground: "#dec17b",
    furrow: "#97703e",
    ridge: "#f6db8c",
    shade: "#a87630",
    light: "#fff0ae",
  },
  greens: {
    ground: "#bfad73",
    furrow: "#846241",
    ridge: "#94a056",
    shade: "#485c37",
    light: "#d2d980",
  },
  ploughed: {
    ground: "#b27c54",
    furrow: "#6e4935",
    ridge: "#d5a175",
    shade: "#7c4c33",
    light: "#ebbc8e",
  },
};

// A seamless strip with a little variation along each furrow. Keep it anchored
// to the map so moving one corner of the field leaves the other rows in place.
const FieldRows = memo(function FieldRows({ crop }: { crop: Crop }) {
  const palette = colors[crop];
  const rand = randomSource(379);
  return (
    <>
      <rect width="96" height="48" fill={palette.ground} />
      {Array.from({ length: 6 }, (_, row) => {
        const offset = rand() * 2 - 1;
        const line = `M0 4 q24 ${offset} 48 0 t48 0`;
        let marks = "",
          shine = "";
        for (let x = 2; x < 94; x += crop === "greens" ? 6 : 2 + rand() * 2) {
          const y = 4 + (rand() - 0.5) * 1.6;
          if (crop === "greens") {
            marks += `M${x} ${y}q-4 -1 -2 -3q2 0 2 3q1 -4 3 -2q0 3 -3 2q2 2 0 3q-2 -1 0 -3`;
            shine += `M${x - 1.6} ${y - 2}l1.5 1.6l1.4 -1.2`;
          } else if (crop === "grain") {
            marks += `M${x} ${y + 2}l-1 -3m1 3l1.4 -3.2`;
            shine += `M${x} ${y}l-.4 -1.9`;
          } else {
            marks += `M${x} ${y + 1.6}h${rand() * 2}`;
            shine += `M${x} ${y - 1.7}h${rand() * 2.2}`;
          }
        }
        return (
          <g key={row} transform={`translate(0 ${row * 8})`} strokeLinecap="round">
            <path d={line} fill="none" stroke={palette.furrow} strokeWidth="7.5" />
            <path
              d={line}
              fill="none"
              stroke={palette.ridge}
              strokeWidth="5.6"
              transform="translate(0 -.65)"
            />
            <path
              d={marks}
              fill={crop === "greens" ? palette.ridge : "none"}
              stroke={palette.shade}
              strokeWidth=".84"
            />
            <path d={shine} fill="none" stroke={palette.light} strokeWidth="1.1" />
          </g>
        );
      })}
    </>
  );
});

export function FieldTerrain({ node, outline }: { node: MapNode; outline: string }) {
  const id = useId();
  return (
    <g pointerEvents="none" fillRule="evenodd" strokeLinejoin="round">
      <defs>
        <pattern
          id={id}
          width="96"
          height="48"
          patternUnits="userSpaceOnUse"
          patternTransform={`rotate(${node.rowAngle ?? 25})`}
        >
          <FieldRows crop={node.crop ?? "grain"} />
        </pattern>
      </defs>
      <path d={outline} fill={`url(#${id})`} stroke="#645139" strokeWidth="4.5" />
      <path d={outline} fill="none" stroke="#dac69b" strokeWidth="3" />
      <path d={outline} fill="none" stroke="#7b6846" strokeDasharray="1 3 2 5" strokeWidth="1.4" />
    </g>
  );
}
