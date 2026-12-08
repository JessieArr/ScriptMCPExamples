import { entityField, readTool } from "./_read.ts";

export default readTool(
  "ha-camera-image-get", "Read a camera snapshot. Returns a JSON object with mimeType, base64 data, and encoding; not a stream.",
  args => `camera_proxy/${encodeURIComponent(args.entity_id as string)}`,
  { entity_id: { ...entityField, pattern: "^camera\\.[a-z0-9_]+$", description: "Camera entity ID, for example camera.front_door." } },
  ["entity_id"], "image",
);
