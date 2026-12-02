/** Prefijo opcional de id de tarea al inicio del asunto (p. ej. "T08 "). */
const TASK_ID_PREFIX = /^T\d{2,}\s+/;

/** @type {import("@commitlint/types").UserConfig} */
const config = {
  extends: ["@commitlint/config-conventional"],
  plugins: [
    {
      rules: {
        // La descripción va en minúsculas (convención del proyecto), pero puede
        // empezar por un id de tarea: "fix(review-2): T08 validar ...".
        "subject-lowercase-start": ({ subject }) => {
          const rest = (subject ?? "").replace(TASK_ID_PREFIX, "");
          return [
            !/^\p{Lu}/u.test(rest),
            "la descripción debe empezar en minúscula (se admite un id de tarea como T08)",
          ];
        },
      },
    },
  ],
  rules: {
    // Sustituida por "subject-lowercase-start": la regla por defecto rechaza
    // "T08 validar ..." por considerarlo sentence-case.
    "subject-case": [0],
    "subject-lowercase-start": [2, "always"],
  },
};

export default config;
