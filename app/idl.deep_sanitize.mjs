import fs from "fs";

const P = "app/idl.client.json";
const idl = JSON.parse(fs.readFileSync(P, "utf8"));

function deepClean(o, path = []) {
  if (Array.isArray(o)) {
    o.forEach((v, i) => deepClean(v, path.concat(i)));
    return;
  }
  if (o && typeof o === "object") {
    // remove any 'address' key (regardless of value)
    if ("address" in o) {
      delete o.address;
    }
    // if there's pda.programId that is an object with an 'address', drop it
    if (o.pda && o.pda.programId && typeof o.pda.programId === "object") {
      // Anchor only needs seeds for client calls; programId here often causes issues
      delete o.pda.programId;
    }
    for (const k of Object.keys(o)) deepClean(o[k], path.concat(k));
  }
}

deepClean(idl);
fs.writeFileSync(P, JSON.stringify(idl, null, 2));
console.log("✅ Deep-sanitized", P);
