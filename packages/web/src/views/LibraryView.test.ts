import { enableAutoUnmount, mount } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import LibraryView from "./LibraryView.vue";

enableAutoUnmount(afterEach);

const entry = {
  id: "e1",
  kind: "custom",
  script: null,
  sourceText: "暑い",
  segments: [{ text: "暑", reading: "あつ" }, { text: "い" }],
  reading: "あつい",
  romaji: "atsui",
  focus: { start: 0, end: 2 },
  focusText: "暑い",
  focusAnswer: "あつい",
  translation: "It's hot",
  focusTranslation: "hot",
  tags: ["weather"],
  notes: null,
  createdAt: "2026-08-11T00:00:00.000Z",
  updatedAt: "2026-08-11T00:00:00.000Z",
};

const stubApi = () => {
  // Branches on the method rather than the path: the list, the patch and the delete share a prefix.
  const fetchMock = vi.fn((_path: string, init?: RequestInit) => {
    const body =
      init?.method === "PATCH"
        ? { entry, cards: { created: [], revived: [], retired: ["focus_meaning"] }, warnings: [] }
        : { entries: [entry] };

    return Promise.resolve(
      new Response(JSON.stringify(body), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
  });

  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
};

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

const open = async () => {
  const fetchMock = stubApi();
  const wrapper = mount(LibraryView);
  await settle();
  await wrapper.vm.$nextTick();
  return { wrapper, fetchMock };
};

describe("browsing", () => {
  it("loads the user's own content by default", async () => {
    const { wrapper, fetchMock } = await open();

    expect(fetchMock.mock.calls[0]?.[0]).toContain("kind=custom");
    expect(wrapper.text()).toContain("atsui");
    expect(wrapper.text()).toContain("It's hot");
  });

  it("sends the search term", async () => {
    const { wrapper, fetchMock } = await open();

    await wrapper.get('[data-testid="search"]').setValue("暑");
    await wrapper.get('[data-testid="reload"]').trigger("click");
    await settle();

    const path = fetchMock.mock.calls[fetchMock.mock.calls.length - 1]?.[0] ?? "";
    expect(new URLSearchParams(path.split("?")[1]).get("search")).toBe("暑");
  });
});

describe("editing", () => {
  it("prefills the form from the entry", async () => {
    const { wrapper } = await open();
    await wrapper.get('[data-testid="edit-e1"]').trigger("click");

    const inputs = wrapper.findAll(".editor input");
    expect((inputs[0]?.element as HTMLInputElement).value).toBe("あつい");
    expect((inputs[1]?.element as HTMLInputElement).value).toBe("It's hot");
    expect((inputs[3]?.element as HTMLInputElement).value).toBe("weather");
  });

  // Emptying a field must send null, not "" — the API rejects "" and treats null as "clear".
  it("sends null for a field the user emptied", async () => {
    const { wrapper, fetchMock } = await open();
    await wrapper.get('[data-testid="edit-e1"]').trigger("click");

    const inputs = wrapper.findAll(".editor input");
    await inputs[2]?.setValue("");
    await wrapper.get('[data-testid="save-e1"]').trigger("click");
    await settle();

    const patch = fetchMock.mock.calls.find(([, init]) => init?.method === "PATCH");
    expect(JSON.parse(String(patch?.[1]?.body))).toMatchObject({
      focusTranslation: null,
      translation: "It's hot",
    });
  });

  it("splits tags and drops the blanks", async () => {
    const { wrapper, fetchMock } = await open();
    await wrapper.get('[data-testid="edit-e1"]').trigger("click");

    await wrapper.findAll(".editor input")[3]?.setValue(" games , , weather ");
    await wrapper.get('[data-testid="save-e1"]').trigger("click");
    await settle();

    const patch = fetchMock.mock.calls.find(([, init]) => init?.method === "PATCH");
    expect(JSON.parse(String(patch?.[1]?.body)).tags).toEqual(["games", "weather"]);
  });

  it("closes the form after saving", async () => {
    const { wrapper } = await open();
    await wrapper.get('[data-testid="edit-e1"]').trigger("click");
    await wrapper.get('[data-testid="save-e1"]').trigger("click");
    await settle();

    expect(wrapper.find(".editor").exists()).toBe(false);
  });
});

describe("deleting", () => {
  it("asks first, and does nothing if declined", async () => {
    const { wrapper, fetchMock } = await open();
    vi.stubGlobal(
      "confirm",
      vi.fn(() => false),
    );

    await wrapper.get('[data-testid="delete-e1"]').trigger("click");
    await settle();

    expect(fetchMock.mock.calls.some(([, init]) => init?.method === "DELETE")).toBe(false);
    expect(wrapper.text()).toContain("atsui");
  });

  it("removes the entry once confirmed", async () => {
    const { wrapper, fetchMock } = await open();
    vi.stubGlobal(
      "confirm",
      vi.fn(() => true),
    );

    await wrapper.get('[data-testid="delete-e1"]').trigger("click");
    await settle();

    expect(fetchMock.mock.calls.some(([, init]) => init?.method === "DELETE")).toBe(true);
    expect(wrapper.find('[data-testid="empty"]').exists()).toBe(true);
  });
});
