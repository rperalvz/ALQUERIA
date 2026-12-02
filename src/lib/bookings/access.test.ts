import { describe, expect, it } from "vitest";

import { decideBookingAccess } from "@/lib/bookings/access";

const HOST_ID = "host-1";

describe("decideBookingAccess", () => {
  it("sin sesión hay que iniciar sesión", () => {
    expect(decideBookingAccess(null, HOST_ID)).toBe("anonymous");
  });

  it("R-06: un anfitrión no reserva casas ajenas", () => {
    expect(decideBookingAccess({ id: "host-2", role: "host" }, HOST_ID)).toBe("host");
  });

  it("R-05: nadie reserva su propia casa, tenga el rol que tenga", () => {
    expect(decideBookingAccess({ id: HOST_ID, role: "host" }, HOST_ID)).toBe("own-house");
    expect(decideBookingAccess({ id: HOST_ID, role: "guest" }, HOST_ID)).toBe("own-house");
  });

  it("un inquilino puede reservar una casa ajena", () => {
    expect(decideBookingAccess({ id: "guest-1", role: "guest" }, HOST_ID)).toBe("allowed");
  });
});
