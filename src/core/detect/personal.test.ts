import { describe, expect, it } from "vitest";
import type { PersonalCategory } from "./categories";
import { detectPersonal } from "./personal";

// Every value below is invented; the document numbers and IBANs only pass their check digits.
const found = (text: string) =>
  detectPersonal(text).map((m) => ({
    value: text.slice(m.offset, m.offset + m.length),
    category: m.category,
    ruleId: m.ruleId,
  }));

const positives: [string, string, string, PersonalCategory, string][] = [
  [
    "email",
    "mail jane.doe@example.com now",
    "jane.doe@example.com",
    "email",
    "email",
  ],
  [
    "email with plus tag",
    "a.b+tag@sub.example.co.uk",
    "a.b+tag@sub.example.co.uk",
    "email",
    "email",
  ],
  [
    "email before a full stop",
    "write to ana_1@example.org.",
    "ana_1@example.org",
    "email",
    "email",
  ],
  [
    "phone BR with country code",
    "tel +55 (11) 91234-5678 ok",
    "+55 (11) 91234-5678",
    "phone",
    "phone-international",
  ],
  [
    "phone BR international spaced",
    "+55 11 91234-5678",
    "+55 11 91234-5678",
    "phone",
    "phone-international",
  ],
  [
    "phone BR international bare",
    "+5511912345678",
    "+5511912345678",
    "phone",
    "phone-international",
  ],
  [
    "phone BR with parentheses",
    "ligue (11) 91234-5678",
    "(11) 91234-5678",
    "phone",
    "phone-br-parentheses",
  ],
  [
    "phone BR landline",
    "(21) 2345-6789",
    "(21) 2345-6789",
    "phone",
    "phone-br-parentheses",
  ],
  [
    "phone BR with space",
    "cel 11 91234-5678",
    "11 91234-5678",
    "phone",
    "phone-br-spaced",
  ],
  [
    "phone US international",
    "+1 202 555 0143",
    "+1 202 555 0143",
    "phone",
    "phone-international",
  ],
  [
    "phone US with parentheses",
    "call (202) 555-0143",
    "(202) 555-0143",
    "phone",
    "phone-nanp-parentheses",
  ],
  ["phone US dashes", "202-555-0143", "202-555-0143", "phone", "phone-nanp"],
  ["phone US dots", "202.555.0143", "202.555.0143", "phone", "phone-nanp"],
  [
    "phone UK",
    "+44 20 7946 0958",
    "+44 20 7946 0958",
    "phone",
    "phone-international",
  ],
  ["cpf formatted", "CPF 529.982.247-25", "529.982.247-25", "cpf-cnpj", "cpf"],
  ["cpf bare", "cpf:52998224725.", "52998224725", "cpf-cnpj", "cpf"],
  ["cpf, second sample", "111.444.777-35", "111.444.777-35", "cpf-cnpj", "cpf"],
  [
    "cnpj formatted",
    "CNPJ 11.222.333/0001-81",
    "11.222.333/0001-81",
    "cpf-cnpj",
    "cnpj",
  ],
  ["cnpj bare", "11444777000161", "11444777000161", "cpf-cnpj", "cnpj"],
  [
    "cnpj alphanumeric",
    "12.ABC.345/01DE-35",
    "12.ABC.345/01DE-35",
    "cpf-cnpj",
    "cnpj",
  ],
  [
    "cnpj alphanumeric bare",
    "id AB123CD456EF80",
    "AB123CD456EF80",
    "cpf-cnpj",
    "cnpj",
  ],
  [
    "iban grouped",
    "IBAN GB82 WEST 1234 5698 7654 32",
    "GB82 WEST 1234 5698 7654 32",
    "iban",
    "iban",
  ],
  [
    "iban compact",
    "DE89370400440532013000",
    "DE89370400440532013000",
    "iban",
    "iban",
  ],
  [
    "iban BR",
    "BR1800360305000010009795493C1",
    "BR1800360305000010009795493C1",
    "iban",
    "iban",
  ],
  [
    "iban NO, shortest",
    "NO93 8601 1117 947",
    "NO93 8601 1117 947",
    "iban",
    "iban",
  ],
  [
    "iban FR with letters",
    "FR14 2004 1010 0505 0001 3M02 606",
    "FR14 2004 1010 0505 0001 3M02 606",
    "iban",
    "iban",
  ],
  [
    "iban followed by a 4-letter word",
    "BE68 5390 0754 7034 SEPA",
    "BE68 5390 0754 7034",
    "iban",
    "iban",
  ],
  [
    "email with an accented local part",
    "joão@x.com",
    "joão@x.com",
    "email",
    "email",
  ],
  [
    "email after an accented word",
    "Olá joão.silva@example.com.br",
    "joão.silva@example.com.br",
    "email",
    "email",
  ],
  [
    "phone US with 1 prefix",
    "Tel: 1-202-555-0143",
    "1-202-555-0143",
    "phone",
    "phone-nanp",
  ],
  [
    "phone US toll free",
    "1-800-555-0199",
    "1-800-555-0199",
    "phone",
    "phone-nanp",
  ],
  [
    "phone US with spaces",
    "call 202 555 0143 now",
    "202 555 0143",
    "phone",
    "phone-nanp",
  ],
  [
    "phone US 1 prefix and parentheses",
    "1 (202) 555-0143",
    "1 (202) 555-0143",
    "phone",
    "phone-nanp-parentheses",
  ],
  [
    "phone BR with a spaced 9",
    "(11) 9 1234-5678",
    "(11) 9 1234-5678",
    "phone",
    "phone-br-parentheses",
  ],
  [
    "phone BR international with a spaced 9",
    "+55 11 9 1234-5678",
    "+55 11 9 1234-5678",
    "phone",
    "phone-international",
  ],
  [
    "phone BR spaced with a spaced 9",
    "cel 11 9 1234-5678",
    "11 9 1234-5678",
    "phone",
    "phone-br-spaced",
  ],
  [
    "phone BR followed by a count",
    "+55 11 91234-5678 12 items",
    "+55 11 91234-5678",
    "phone",
    "phone-international",
  ],
  [
    "phone US followed by a year",
    "+1 202 555 0143 2024",
    "+1 202 555 0143",
    "phone",
    "phone-international",
  ],
  [
    "phone FR in pairs",
    "+33 1 23 45 67 89",
    "+33 1 23 45 67 89",
    "phone",
    "phone-international",
  ],
  ["ipv6 after a label", "IPv6:2001:db8::1", "2001:db8::1", "ip", "ipv6"],
  [
    "ipv6 after a label and a space",
    "IPv6: 2001:db8::1",
    "2001:db8::1",
    "ip",
    "ipv6",
  ],
  [
    "iban RU",
    "RU02 0445 2560 0407 0281 0412 3456 7890 1",
    "RU02 0445 2560 0407 0281 0412 3456 7890 1",
    "iban",
    "iban",
  ],
  ["ipv4", "host 192.168.10.25 up", "192.168.10.25", "ip", "ipv4"],
  ["ipv4 with port", "10.0.0.1:8080", "10.0.0.1", "ip", "ipv4"],
  ["ipv4 before a full stop", "from 203.0.113.7.", "203.0.113.7", "ip", "ipv4"],
  ["ipv4 broadcast", "255.255.255.255", "255.255.255.255", "ip", "ipv4"],
  ["ipv4 that reads as a version", "version 1.2.3.4", "1.2.3.4", "ip", "ipv4"],
  [
    "ipv6 full",
    "2001:0db8:85a3:0000:0000:8a2e:0370:7334",
    "2001:0db8:85a3:0000:0000:8a2e:0370:7334",
    "ip",
    "ipv6",
  ],
  ["ipv6 compressed", "addr 2001:db8::1 ok", "2001:db8::1", "ip", "ipv6"],
  ["ipv6 loopback", "::1", "::1", "ip", "ipv6"],
  [
    "ipv6 link-local",
    "fe80::1ff:fe23:4567:890a",
    "fe80::1ff:fe23:4567:890a",
    "ip",
    "ipv6",
  ],
  [
    "ipv6 with IPv4 tail",
    "::ffff:192.0.2.128",
    "::ffff:192.0.2.128",
    "ip",
    "ipv6",
  ],
  ["ipv6 before a full stop", "see 2001:db8::1.", "2001:db8::1", "ip", "ipv6"],
  [
    "email with a space before the @",
    "mail jane.doe @example.com today",
    "jane.doe @example.com",
    "email",
    "email",
  ],
  [
    "one-word address with a space before the @",
    "contato @empresa.com.br",
    "contato @empresa.com.br",
    "email",
    "email",
  ],
  [
    "address whose local part is a label word, with no space",
    "email@company.com",
    "email@company.com",
    "email",
    "email",
  ],
  [
    "address after cc",
    "cc john.doe@company.com",
    "john.doe@company.com",
    "email",
    "email",
  ],
  [
    "email with a space before the top level domain",
    "mail jane.doe@example .com today",
    "jane.doe@example .com",
    "email",
    "email",
  ],
  [
    "email with a space before the @ and a dot",
    "jane.doe @sub.example .co.uk",
    "jane.doe @sub.example .co.uk",
    "email",
    "email",
  ],
  [
    "email at a sentence end before a short word",
    "mail jane@example.com. So it goes",
    "jane@example.com",
    "email",
    "email",
  ],
  [
    "email with a spaced rare top level domain",
    "jane@example .museum.",
    "jane@example .museum",
    "email",
    "email",
  ],
];

describe("detectPersonal true positives", () => {
  it.each(positives)("%s", (_name, text, value, category, ruleId) => {
    expect(found(text)).toEqual([{ value, category, ruleId }]);
  });
});

const negatives: [string, string][] = [
  ["image file name", "icon@2x.png and logo@3x.JPG"],
  ["image file name with a path", "assets/icon@2x.webp"],
  ["address without a domain dot", "user@localhost"],
  ["phone-like date after a plus", "+2024-01-15"],
  ["a word ending in two colons", "Add:: and Fade:: and Face::"],
  ["ipv6 with no digit", "dead::beef"],
  ["a mention", "thanks @jane for the review"],
  ["a dotted mention after cc", "cc @john.doe"],
  ["a domain handle after a label", "Email @company.com"],
  ["short top-level domain", "foo@bar.c"],
  ["digit top-level domain", "x@1.2.3"],
  ["at sign alone", "a @ b"],
  ["date", "2024-01-15 and 15.03.2024 and 12/31/2024"],
  ["time", "12:30:45 and 08:15"],
  ["bare digit run", "order 1234567890 total 4821"],
  ["long id", "id 123456789012345678"],
  ["too few digits after plus", "+49 123"],
  ["too many digits after plus", "+1234567890123456789"],
  ["plus in code", "C++ 11 2020 and 1+1=2"],
  ["ssn-like", "123-45-6789"],
  ["area code starting with 1", "123-456-7890"],
  ["brazilian zip code", "CEP 01310-100"],
  ["cpf with wrong check digit", "529.982.247-26"],
  ["cpf with swapped digits", "529.982.274-25"],
  ["cpf bare with wrong check digit", "52998224726"],
  ["cpf of one repeated digit", "111.111.111-11 and 00000000000"],
  ["cpf inside a longer number", "9529982247250"],
  ["cnpj with wrong check digit", "11.222.333/0001-82"],
  ["cnpj of one repeated digit", "00.000.000/0000-00 and 11111111111111"],
  ["cnpj alphanumeric with wrong check digit", "12.ABC.345/01DE-36"],
  ["iban with wrong check digits", "GB82 WEST 1234 5698 7654 33"],
  [
    "iban with the right checksum but a wrong length",
    "GB82 WEST 1234 5698 7654 3",
  ],
  ["iban of an unknown country", "ZZ00 0000 0000 0000 0000"],
  ["lower case iban", "gb82 west 1234 5698 7654 32"],
  ["all-caps word", "REQUEST FAILED WITH TIMEOUT ERROR"],
  ["spaces on both sides of an @", "meet me @ home .so"],
  ["a space after the @", "meet me @ home.so"],
  ["a space after the dot", "write to jane@example. so we can talk"],
  ["an @ with no domain dot", "meet me @home soon"],
  ["ipv4 octet over 255", "256.1.1.1 and 1.1.1.300"],
  ["ipv4 with five parts", "10.0.0.1.5"],
  ["ipv4 with a leading zero", "01.02.03.004"],
  ["ipv4 with three parts", "10.0.1"],
  ["four-part build number", "10.0.19045.3693"],
  ["mac address", "00:1A:2B:3C:4D:5E"],
  ["ipv6 with a bad group", "2001:db8::g1"],
  ["ipv6 with two compressions", "2001::db8::1"],
  ["ipv6 with too many groups", "1:2:3:4:5:6:7:8:9"],
  ["scope operator", "std::string and Error:: ok"],
];

describe("detectPersonal look-alike negatives", () => {
  it.each(negatives)("%s", (_name, text) => {
    expect(found(text)).toEqual([]);
  });
});

describe("detectPersonal", () => {
  it("finds several kinds in one text, in order, with offsets", () => {
    const text = "jane@example.com / +1 202 555 0143 / 192.168.0.1";
    expect(detectPersonal(text)).toEqual([
      { offset: 0, length: 16, category: "email", ruleId: "email" },
      {
        offset: 19,
        length: 15,
        category: "phone",
        ruleId: "phone-international",
      },
      { offset: 37, length: 11, category: "ip", ruleId: "ipv4" },
    ]);
  });

  it("looks only for the requested categories", () => {
    const text = "jane@example.com / +1 202 555 0143 / 192.168.0.1";
    expect(detectPersonal(text, ["phone"]).map((m) => m.category)).toEqual([
      "phone",
    ]);
    expect(detectPersonal(text, [])).toEqual([]);
  });

  it("does not read a phone number out of a longer international one", () => {
    expect(found("+55 (11) 91234-5678")).toHaveLength(1);
  });

  it("stays fast on a very long digit run", () => {
    const start = performance.now();
    detectPersonal(`+${"1".repeat(50_000)} ${"a1:".repeat(20_000)}`);
    expect(performance.now() - start).toBeLessThan(1000);
  });

  it("keeps a document number out of the phone rules", () => {
    expect(found("529.982.247-25").map((m) => m.category)).toEqual([
      "cpf-cnpj",
    ]);
  });

  it("finds matches across lines", () => {
    expect(
      found("a@example.com\n+55 11 91234-5678\n::1").map((m) => m.value),
    ).toEqual(["a@example.com", "+55 11 91234-5678", "::1"]);
  });
});
