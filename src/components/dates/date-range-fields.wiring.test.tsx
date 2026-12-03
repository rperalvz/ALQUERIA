import type { ReactElement } from "react";
import { describe, expect, it, vi } from "vitest";

import { DateRangeFields, type DateRange } from "@/components/dates/date-range-fields";

// Sin DOM: se sustituye `useState` para poder llamar al componente como una
// función y comprobar que el `onChange` de cada campo se conecta con
// `reconcileCheckOut` y con `onRangeChange`. (La lógica en sí está probada en
// src/lib/date-range.test.ts.)
const setRange = vi.fn();
vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();
  return { ...actual, useState: (initial: unknown) => [initial, setRange] };
});

const TODAY = "2027-01-10";
const checkIn = { id: "in", name: "check_in", label: "Entrada" };
const checkOut = { id: "out", name: "check_out", label: "Salida" };

type FieldProps = Readonly<{ onChange: (value: string) => void }>;

/** Los dos campos (entrada y salida) que renderiza el componente. */
function renderFields(props: {
  defaultCheckIn?: string;
  defaultCheckOut?: string;
  maxNights?: number;
  onRangeChange: (range: DateRange) => void;
}): { onCheckInChange: (value: string) => void; onCheckOutChange: (value: string) => void } {
  const root = DateRangeFields({
    today: TODAY,
    checkIn,
    checkOut,
    ...props,
  }) as ReactElement<{ children: ReactElement<FieldProps>[] }>;
  const [inField, outField] = root.props.children;
  if (inField === undefined || outField === undefined) {
    throw new Error("faltan los campos de fecha");
  }
  return { onCheckInChange: inField.props.onChange, onCheckOutChange: outField.props.onChange };
}

describe("DateRangeFields: conexión de onChange con reconcileCheckOut", () => {
  it("al cambiar la entrada, vacía la salida si deja de ser válida y avisa del rango", () => {
    const onRangeChange = vi.fn();
    const { onCheckInChange } = renderFields({
      defaultCheckIn: "2027-02-01",
      defaultCheckOut: "2027-02-05",
      onRangeChange,
    });

    onCheckInChange("2027-02-10");

    expect(onRangeChange).toHaveBeenCalledWith({ checkIn: "2027-02-10", checkOut: "" });
    expect(setRange).toHaveBeenLastCalledWith({ checkIn: "2027-02-10", checkOut: "" });
  });

  it("al cambiar la entrada, conserva la salida si sigue siendo válida", () => {
    const onRangeChange = vi.fn();
    const { onCheckInChange } = renderFields({
      defaultCheckIn: "2027-02-01",
      defaultCheckOut: "2027-02-05",
      onRangeChange,
    });

    onCheckInChange("2027-02-02");

    expect(onRangeChange).toHaveBeenCalledWith({ checkIn: "2027-02-02", checkOut: "2027-02-05" });
  });

  it("con límite de noches, vacía una salida que lo supera al mover la entrada", () => {
    const onRangeChange = vi.fn();
    const { onCheckInChange } = renderFields({
      defaultCheckIn: "2027-02-01",
      defaultCheckOut: "2027-02-20",
      maxNights: 30,
      onRangeChange,
    });

    onCheckInChange("2027-01-01");

    expect(onRangeChange).toHaveBeenCalledWith({ checkIn: "2027-01-01", checkOut: "" });
  });

  it("al cambiar la salida, solo cambia la salida", () => {
    const onRangeChange = vi.fn();
    const { onCheckOutChange } = renderFields({
      defaultCheckIn: "2027-02-01",
      defaultCheckOut: "2027-02-05",
      onRangeChange,
    });

    onCheckOutChange("2027-02-07");

    expect(onRangeChange).toHaveBeenCalledWith({ checkIn: "2027-02-01", checkOut: "2027-02-07" });
  });
});
