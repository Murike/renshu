import { joinSegments, segmentize, type FocusRange, type Segment } from "@renshu/shared";
import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import SegmentEditor from "./SegmentEditor.vue";

/**
 * The editor's contract, per the `frontend` skill. These tests exist because the failure mode is
 * silent: a merge that moves the focus, or a chip split from a surrogate pair, looks fine on screen
 * and stores something wrong.
 */
const editor = (text: string, focus: FocusRange | null = null) => {
  let segments = segmentize(text);
  let currentFocus = focus;

  const wrapper = mount(SegmentEditor, {
    props: {
      segments,
      focus: currentFocus,
      // Emulate the parent's v-model so state advances between interactions.
      "onUpdate:segments": async (next: Segment[]) => {
        segments = next;
        await wrapper.setProps({ segments: next });
      },
      "onUpdate:focus": async (next: FocusRange | null) => {
        currentFocus = next;
        await wrapper.setProps({ focus: next });
      },
    },
  });

  return {
    wrapper,
    segments: () => segments,
    focus: () => currentFocus,
    chip: (index: number) => wrapper.get(`[data-testid="chip-${index}"]`),
    click: async (index: number) => wrapper.get(`[data-testid="chip-${index}"]`).trigger("click"),
    merge: () => wrapper.get('[data-testid="merge"]'),
    setFocus: () => wrapper.get('[data-testid="set-focus"]'),
    split: (index: number) => wrapper.get(`[data-testid="split-${index}"]`),
    reading: (index: number) => wrapper.findAll("input.reading")[index],
  };
};

describe("chips", () => {
  it("renders one chip per grapheme", () => {
    const view = editor("今日は");

    expect(view.wrapper.findAll(".chip")).toHaveLength(3);
    expect(view.chip(0).text()).toBe("今");
  });

  // split("") would break this into lone surrogates.
  it("keeps a character outside the basic multilingual plane in one chip", () => {
    const view = editor("𠮟る");

    expect(view.wrapper.findAll(".chip")).toHaveLength(2);
    expect(view.chip(0).text()).toBe("𠮟");
  });
});

describe("readings", () => {
  it("stores what is typed above a symbol", async () => {
    const view = editor("今日");
    await view.reading(0)?.setValue("きょ");

    expect(view.segments()[0]).toEqual({ text: "今", reading: "きょ" });
  });

  it("treats an emptied input as no reading rather than an empty one", async () => {
    const view = editor("今");
    await view.reading(0)?.setValue("きょう");
    await view.reading(0)?.setValue("");

    expect(view.segments()[0]).toEqual({ text: "今" });
  });

  it("trims a reading", async () => {
    const view = editor("今");
    await view.reading(0)?.setValue("  きょう  ");

    expect(view.segments()[0]?.reading).toBe("きょう");
  });
});

describe("merging", () => {
  it("stays disabled until at least two chips are selected", async () => {
    const view = editor("今日は");
    expect(view.merge().attributes("disabled")).toBeDefined();

    await view.click(0);
    expect(view.merge().attributes("disabled")).toBeDefined();

    await view.click(1);
    expect(view.merge().attributes("disabled")).toBeUndefined();
  });

  it("refuses a non-adjacent selection", async () => {
    const view = editor("今日は");
    await view.click(0);
    await view.click(2);

    expect(view.merge().attributes("disabled")).toBeDefined();
    expect(view.wrapper.text()).toContain("Select adjacent symbols");
  });

  it("merges two chips into one span carrying one reading", async () => {
    const view = editor("今日は");
    await view.reading(0)?.setValue("きょ");
    await view.reading(1)?.setValue("う");
    await view.click(0);
    await view.click(1);
    await view.merge().trigger("click");

    expect(view.segments()).toEqual([{ text: "今日", reading: "きょう" }, { text: "は" }]);
  });

  it("never changes the text it is editing", async () => {
    const view = editor("今日は暑いです");
    await view.click(0);
    await view.click(1);
    await view.merge().trigger("click");

    expect(joinSegments(view.segments())).toBe("今日は暑いです");
  });

  // The bug this component exists to avoid: a merge before the focus shifts every later index.
  it("carries the focus across a merge that happens before it", async () => {
    const view = editor("今日は暑いです");
    await view.click(3);
    await view.click(4);
    await view.setFocus().trigger("click");
    expect(view.focus()).toEqual({ start: 3, end: 5 });

    await view.click(0);
    await view.click(1);
    await view.merge().trigger("click");

    expect(view.focus()).toEqual({ start: 2, end: 4 });
    const focused = view.segments().slice(view.focus()?.start, view.focus()?.end);
    expect(joinSegments(focused)).toBe("暑い");
  });

  it("clears the selection afterwards", async () => {
    const view = editor("今日は");
    await view.click(0);
    await view.click(1);
    await view.merge().trigger("click");

    expect(view.merge().attributes("disabled")).toBeDefined();
  });
});

describe("splitting", () => {
  it("offers a split only on a merged chip", async () => {
    const view = editor("今日");
    expect(view.wrapper.find('[data-testid="split-0"]').exists()).toBe(false);

    await view.click(0);
    await view.click(1);
    await view.merge().trigger("click");

    expect(view.wrapper.find('[data-testid="split-0"]').exists()).toBe(true);
  });

  it("splits back into graphemes, dropping the reading it cannot distribute", async () => {
    const view = editor("今日");
    await view.reading(0)?.setValue("きょう");
    await view.click(0);
    await view.click(1);
    await view.merge().trigger("click");
    await view.split(0).trigger("click");

    expect(view.segments()).toEqual([{ text: "今" }, { text: "日" }]);
  });

  it("carries the focus across a split before it", async () => {
    const view = editor("今日は暑いです");
    await view.click(0);
    await view.click(1);
    await view.merge().trigger("click");

    await view.click(2);
    await view.click(3);
    await view.setFocus().trigger("click");
    expect(joinSegments(view.segments().slice(2, 4))).toBe("暑い");

    await view.split(0).trigger("click");

    const focused = view.segments().slice(view.focus()?.start, view.focus()?.end);
    expect(joinSegments(focused)).toBe("暑い");
  });
});

describe("focus", () => {
  it("stays disabled with nothing selected", async () => {
    const view = editor("今日");
    expect(view.setFocus().attributes("disabled")).toBeDefined();

    await view.click(0);
    expect(view.setFocus().attributes("disabled")).toBeUndefined();
  });

  it("accepts a single symbol", async () => {
    const view = editor("今日は");
    await view.click(2);
    await view.setFocus().trigger("click");

    expect(view.focus()).toEqual({ start: 2, end: 3 });
  });

  it("marks the focused chips", async () => {
    const view = editor("今日は");
    await view.click(0);
    await view.click(1);
    await view.setFocus().trigger("click");

    expect(view.wrapper.findAll(".chip.focused")).toHaveLength(2);
  });

  it("can be moved to a different range", async () => {
    const view = editor("今日は");
    await view.click(0);
    await view.setFocus().trigger("click");
    await view.click(2);
    await view.setFocus().trigger("click");

    expect(view.focus()).toEqual({ start: 2, end: 3 });
  });
});
