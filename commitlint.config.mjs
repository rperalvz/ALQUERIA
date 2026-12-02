/** @type {import("@commitlint/types").UserConfig} */
const config = {
  extends: ["@commitlint/config-conventional"],
  rules: {
    // Las descripciones pueden empezar por un id de tarea en mayúscula
    // (p. ej. "fix(review-2): T08 validar ..."), que commitlint detecta como
    // sentence-case. Se permite ese caso y se siguen rechazando los demás.
    "subject-case": [2, "never", ["start-case", "pascal-case", "upper-case"]],
  },
};

export default config;
