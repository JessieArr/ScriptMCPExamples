export default {
  name: "hello",

  description: "Greet someone by name.",

  inputSchema: {
    type: "object",
    properties: {
      name: {
        type: "string",
        description: "Name to greet",
      },
    },
    required: ["name"],
  },

  permissions: {
    read: { allow: [], deny: [] },
    write: { allow: [], deny: [] },
    net: { allow: [], deny: [] },
    env: { allow: [], deny: [] },
    run: { allow: [], deny: [] },
    sys: { allow: [], deny: [] },
  },

  annotations: {
    readOnlyHint: true,
  },

  run({ name }: { name: string }) {
    return `Hello, ${name}!`;
  },
};
