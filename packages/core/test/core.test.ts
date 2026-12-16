import { describe, expect, it } from "vitest";
import {
  canChangeRole,
  formatPhone,
  formatWorkerCode,
  normalizePhone,
  signUpSchema,
} from "../src/index.ts";

describe("normalizePhone", () => {
  it.each(["0803 412 7756", "803 412 7756", "+234 803 412 7756", "2348034127756", "0803-412-7756"])(
    "accepts %s",
    (input) => expect(normalizePhone(input)).toBe("+2348034127756"),
  );
  it.each(["", "12345", "0603 412 7756", "0803 412 775", "0803 412 77566", "+447911123456"])(
    "rejects %s",
    (input) => expect(normalizePhone(input)).toBeNull(),
  );
  it("formats for display", () => expect(formatPhone("+2348034127756")).toBe("0803 412 7756"));
});

it("pads worker codes", () => expect(formatWorkerCode(214)).toBe("COD-0214"));

describe("canChangeRole", () => {
  it("lets only the head pastor grant or remove admin", () => {
    expect(canChangeRole("head_pastor", "worker", "admin")).toBe(true);
    expect(canChangeRole("head_pastor", "admin", "worker")).toBe(true);
    expect(canChangeRole("admin", "worker", "admin")).toBe(false);
    expect(canChangeRole("admin", "admin", "worker")).toBe(false);
  });
  it("lets admins manage ushers", () =>
    expect(canChangeRole("admin", "worker", "usher")).toBe(true));
  it("never touches the head pastor", () => {
    expect(canChangeRole("head_pastor", "head_pastor", "worker")).toBe(false);
    expect(canChangeRole("head_pastor", "admin", "head_pastor")).toBe(false);
  });
  it.each(["worker", "usher"] as const)("gives %s no say", (role) =>
    expect(canChangeRole(role, "worker", "usher")).toBe(false),
  );
});

describe("signUpSchema", () => {
  const base = {
    fullName: "Ada Obi",
    phone: "08034127756",
    email: " Ada@Example.com ",
    departmentId: null,
    otherDepartment: "Car park",
    position: "",
    whatsapp: "",
    consent: true,
  };
  it("normalises input", () =>
    expect(signUpSchema.parse(base)).toMatchObject({
      phone: "+2348034127756",
      email: "ada@example.com",
      position: undefined,
      whatsapp: undefined,
    }));
  it("needs a typed department for Others", () =>
    expect(signUpSchema.safeParse({ ...base, otherDepartment: " " }).success).toBe(false));
  it("needs consent", () =>
    expect(signUpSchema.safeParse({ ...base, consent: false }).success).toBe(false));
  it("needs a surname", () =>
    expect(signUpSchema.safeParse({ ...base, fullName: "Ada" }).success).toBe(false));
});
