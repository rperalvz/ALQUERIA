import { describe, expect, it } from "vitest";

import {
  constrainThumb,
  parsePriceText,
  percentOfScale,
  sliderStep,
  thumbToFieldText,
  thumbValues,
  thumbValueText,
} from "@/lib/catalog/price-range";

describe("parsePriceText", () => {
  it("lee enteros, decimales y coma decimal", () => {
    expect(parsePriceText("50")).toBe(50);
    expect(parsePriceText(" 49,5 ")).toBe(49.5);
    expect(parsePriceText("0")).toBe(0);
  });

  it("vacío, inválido o negativo → null (sin límite)", () => {
    expect(parsePriceText("")).toBeNull();
    expect(parsePriceText("abc")).toBeNull();
    expect(parsePriceText("-3")).toBeNull();
    expect(parsePriceText("Infinity")).toBeNull();
  });
});

describe("thumbValues", () => {
  it("campos vacíos: tiradores en los extremos de la escala", () => {
    expect(thumbValues("", "", 40, 200)).toEqual({ min: 40, max: 200 });
  });

  it("usa los valores de los campos", () => {
    expect(thumbValues("60", "120", 40, 200)).toEqual({ min: 60, max: 120 });
  });

  it("acota los valores fuera de la escala sin tocar el texto", () => {
    expect(thumbValues("10", "999", 40, 200)).toEqual({ min: 40, max: 200 });
  });

  it("los tiradores no se cruzan aunque los campos estén cruzados", () => {
    expect(thumbValues("150", "100", 40, 200)).toEqual({ min: 100, max: 100 });
    expect(thumbValues("300", "", 40, 200)).toEqual({ min: 200, max: 200 });
  });
});

describe("constrainThumb", () => {
  const thumbs = { min: 80, max: 120 };

  it("el mínimo no supera al máximo", () => {
    expect(constrainThumb("min", 150, thumbs)).toBe(120);
    expect(constrainThumb("min", 100, thumbs)).toBe(100);
  });

  it("el máximo no baja del mínimo", () => {
    expect(constrainThumb("max", 50, thumbs)).toBe(80);
    expect(constrainThumb("max", 100, thumbs)).toBe(100);
  });
});

describe("thumbToFieldText", () => {
  it("en el extremo de la escala el campo queda vacío (sin límite)", () => {
    expect(thumbToFieldText("min", 40, 40, 200)).toBe("");
    expect(thumbToFieldText("max", 200, 40, 200)).toBe("");
  });

  it("en cualquier otro punto escribe el valor", () => {
    expect(thumbToFieldText("min", 60, 40, 200)).toBe("60");
    expect(thumbToFieldText("max", 120, 40, 200)).toBe("120");
    // el máximo en el extremo bajo y el mínimo en el alto sí son límites reales
    expect(thumbToFieldText("max", 40, 40, 200)).toBe("40");
    expect(thumbToFieldText("min", 200, 40, 200)).toBe("200");
  });
});

describe("sliderStep", () => {
  it("1 € en escalas pequeñas y un décimo del tramo en las grandes", () => {
    expect(sliderStep(1)).toBe(1);
    expect(sliderStep(5)).toBe(1);
    expect(sliderStep(10)).toBe(1);
    expect(sliderStep(20)).toBe(2);
    expect(sliderStep(100)).toBe(10);
  });
});

describe("thumbValueText", () => {
  const norm = (text: string) => text.replace(/\s/g, " ");

  it("incluye el símbolo €", () => {
    expect(norm(thumbValueText("min", 60, 40, 200))).toBe("60 €");
    expect(norm(thumbValueText("max", 120.5, 40, 200))).toBe("120,50 €");
  });

  it("en los extremos indica que no hay límite", () => {
    expect(norm(thumbValueText("min", 40, 40, 200))).toBe("Sin mínimo (40 €)");
    expect(norm(thumbValueText("max", 200, 40, 200))).toBe("Sin máximo (200 €)");
  });

  it("si el campo está fuera de la escala, dice el valor del campo y no el acotado", () => {
    // Mínimo de la URL (500) por encima de la escala (40–200): el tirador queda en 200.
    expect(norm(thumbValueText("min", 200, 40, 200, 500))).toBe("500 €");
    // Máximo de la URL (10) por debajo de la escala: el tirador queda en 40.
    expect(norm(thumbValueText("max", 40, 40, 200, 10))).toBe("10 €");
  });

  it("si el campo está dentro de la escala o vacío, no cambia nada", () => {
    expect(norm(thumbValueText("min", 60, 40, 200, 60))).toBe("60 €");
    expect(norm(thumbValueText("max", 200, 40, 200, null))).toBe("Sin máximo (200 €)");
  });
});

describe("percentOfScale", () => {
  it("devuelve el porcentaje y no divide por cero", () => {
    expect(percentOfScale(120, 40, 200)).toBe(50);
    expect(percentOfScale(40, 40, 200)).toBe(0);
    expect(percentOfScale(5, 5, 5)).toBe(0);
  });
});
