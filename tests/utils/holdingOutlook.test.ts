import { describe, expect, it } from "vitest";
import { chanceOf, chanceText, moveText } from "../../src/utils/holdingOutlook";
import type { HoldingOutlookDto } from "../../src/api/types";

const scalp: HoldingOutlookDto = { model: "INTRADAY", label: "Next 10 min", holdMinutes: 10, expectedMove: { points: 34.6, percent: 0.14, lowerBound: 23965, upperBound: 24035 }, probabilityOfProfit: 45, pnlAtMove: { up: 1270, down: -1580 }, costToExit: 134.73 };

describe("chance of profit shown on a setup", () => {
  it("over your holding period when the server sent one, with the to-expiry figure in the tooltip", () => {
    const opp = { probabilityOfProfit: 31.9, holdingOutlook: scalp };
    expect(chanceOf(opp)).toBe(45);
    expect(chanceText(opp)).toEqual({ value: 45, label: "chance of profit · Next 10 min", title: expect.stringMatching(/after charges and the exit spread\. Held to expiry instead \(before costs\): 32%\.$/) });
  });

  it("a to-expiry outlook doesn't repeat the to-expiry figure", () => {
    expect(chanceText({ probabilityOfProfit: 43, holdingOutlook: { ...scalp, model: "EXPIRY", label: "To expiry (24 Nov)", probabilityOfProfit: 41 } })?.title).not.toMatch(/Held to expiry instead/);
  });

  it("no outlook (no trader type, older server): the to-expiry figure, said to be before costs", () => {
    expect(chanceOf({ probabilityOfProfit: 31.9 })).toBe(31.9);
    expect(chanceText({ probabilityOfProfit: 31.9 })).toMatchObject({ value: 32, label: "chance of profit", title: expect.stringMatching(/held to expiry, before costs/) });
  });

  it("an outlook with no probability (no IV) falls back to the to-expiry figure; nothing at all shows nothing", () => {
    expect(chanceOf({ probabilityOfProfit: 40, holdingOutlook: { ...scalp, probabilityOfProfit: null } })).toBe(40);
    expect(chanceText({ probabilityOfProfit: null })).toBeNull();
  });

  it("expected move over the hold", () => {
    expect(moveText(scalp)).toBe("±35 (0.14%)");
    expect(moveText({ ...scalp, expectedMove: null })).toBeNull();
  });
});
