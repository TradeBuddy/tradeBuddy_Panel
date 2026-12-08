import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import type { AdminPlanDto, CouponDto, OfferDto } from "../../src/api/subscriptionTypes";

const updateCoupon = vi.fn();
const updateOffer = vi.fn();
const createCoupon = vi.fn();
const plan = (id: string, name: string, isTrial = false) => ({ id, code: id.toUpperCase(), name, isTrial }) as unknown as AdminPlanDto;
const plans = [plan("plan_trial", "Free Trial", true), plan("plan_month_1", "1 Month"), plan("plan_year_1", "1 Year")];
let coupons: CouponDto[] = [];
let offers: OfferDto[] = [];

const ok = () => ({ unwrap: () => Promise.resolve({}) });
vi.mock("../../src/api/subscriptionApi", () => ({
  useGetAdminPlansQuery: () => ({ data: plans }),
  useGetCouponsQuery: () => ({ data: coupons, isLoading: false }),
  useGetOffersQuery: () => ({ data: offers, isLoading: false }),
  useUpdateCouponMutation: () => [updateCoupon, { isLoading: false }],
  useUpdateOfferMutation: () => [updateOffer, { isLoading: false }],
  useCreateCouponMutation: () => [createCoupon, { isLoading: false }],
  useCreateOfferMutation: () => [vi.fn(), { isLoading: false }],
  useCreatePlanMutation: () => [vi.fn(), { isLoading: false }],
  useUpdatePlanMutation: () => [vi.fn(), { isLoading: false }],
  useExtendAccessMutation: () => [vi.fn(), { isLoading: false }],
  useGrantAccessMutation: () => [vi.fn(), { isLoading: false }],
  useRevokeAccessMutation: () => [vi.fn(), { isLoading: false }],
  useGetAdminPaymentsQuery: () => ({ data: undefined }),
  useGetSubscriptionOverviewQuery: () => ({ data: undefined }),
  useGetSubscriptionSettingsQuery: () => ({ data: undefined }),
  useGetSubscriptionUserQuery: () => ({ data: undefined }),
  useSearchSubscriptionUsersQuery: () => ({ data: undefined }),
  useUpdateSubscriptionSettingsMutation: () => [vi.fn(), { isLoading: false }],
}));

const { AdminSubscriptionsPage, changedFields, toLocalInput } = await import("../../src/pages/AdminSubscriptionsPage");

const coupon = (o: Partial<CouponDto> = {}): CouponDto => ({
  id: "cpn_1", code: "WELCOME10", description: "Launch", discountType: "PERCENT", discountValue: 10, maxDiscountPaise: 50_000,
  minOrderPaise: null, planIds: ["plan_month_1"], startsAt: "2026-12-01T04:30:00.000Z", endsAt: "2026-12-31T18:29:00.000Z",
  totalUsageLimit: 100, perUserLimit: 1, firstPurchaseOnly: false, stackable: false, showInCheckout: false, isActive: true, usedCount: 12, ...o,
});
const offer = (o: Partial<OfferDto> = {}): OfferDto => ({
  id: "off_1", name: "Diwali sale", description: "20% off", discountType: "FLAT", discountValue: 10_000, maxDiscountPaise: null,
  planIds: [], startsAt: "2026-11-01T00:00:00.000Z", endsAt: "2026-11-15T00:00:00.000Z", firstPurchaseOnly: false,
  stackableWithCoupons: false, isActive: true, ...o,
});

const renderTab = () =>
  render(
    <MemoryRouter initialEntries={["/admin/subscriptions/coupons"]}>
      <Routes>
        <Route path="/admin/subscriptions/:tab" element={<AdminSubscriptionsPage />} />
      </Routes>
    </MemoryRouter>,
  );
/** The field whose label starts with `label` (labels also hold their hint, e.g. "Valid fromBlank = now"). */
const field = (dialog: HTMLElement, label: string) =>
  within(dialog).getByLabelText(new RegExp(`^${label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`)) as HTMLInputElement;

beforeEach(() => {
  vi.clearAllMocks();
  updateCoupon.mockImplementation(ok);
  updateOffer.mockImplementation(ok);
  coupons = [coupon()];
  offers = [offer()];
});

describe("helpers", () => {
  it("shows stored times in IST in date fields and sends only what changed", () => {
    expect(toLocalInput("2026-12-01T04:30:00.000Z")).toBe("2026-12-01T10:00");
    expect(toLocalInput(null)).toBe("");
    expect(
      changedFields(
        { planIds: ["a", "b"], endsAt: "2026-12-31T18:29:42.123Z", discountValue: 10, maxDiscountPaise: null },
        { planIds: ["b", "a"], endsAt: "2026-12-31T18:29:00.000Z", discountValue: 15, maxDiscountPaise: null },
      ),
    ).toEqual({ discountValue: 15 });
  });
});

describe("editing a coupon", () => {
  it("opens prefilled with the code locked, and saves only the changed fields", async () => {
    const user = userEvent.setup();
    renderTab();
    await user.click(screen.getByRole("button", { name: "Edit coupon WELCOME10" }));
    const dialog = screen.getByRole("dialog", { name: "Edit coupon WELCOME10" });

    expect(field(dialog, "Coupon code")).toHaveValue("WELCOME10");
    expect(field(dialog, "Coupon code")).toHaveAttribute("readonly");
    expect(within(dialog).getByText(/Used 12 times so far/)).toBeInTheDocument();
    expect(field(dialog, "Discount")).toHaveValue("10");
    expect(field(dialog, "Maximum discount")).toHaveValue("500");
    expect(field(dialog, "Valid from")).toHaveValue("2026-12-01T10:00");
    expect(field(dialog, "Valid until")).toHaveValue("2026-12-31T23:59");
    expect(field(dialog, "Total uses")).toHaveValue(100);
    expect(within(dialog).getByRole("checkbox", { name: "1 Month" })).toBeChecked();
    expect(within(dialog).queryByRole("checkbox", { name: "Free Trial" })).toBeNull();

    await user.clear(field(dialog, "Discount"));
    await user.type(field(dialog, "Discount"), "25");
    await user.click(within(dialog).getByRole("checkbox", { name: "1 Year" }));
    await user.clear(field(dialog, "Total uses"));
    await user.type(field(dialog, "Total uses"), "200");
    await user.clear(field(dialog, "Valid until"));
    await user.type(field(dialog, "Valid until"), "2027-01-31T23:59");
    await user.click(within(dialog).getByRole("switch", { name: /Active/ }));
    await user.click(within(dialog).getByRole("button", { name: "Save changes" }));

    expect(updateCoupon).toHaveBeenCalledTimes(1);
    expect(updateCoupon).toHaveBeenCalledWith({
      id: "cpn_1",
      discountValue: 25,
      planIds: ["plan_month_1", "plan_year_1"],
      totalUsageLimit: 200,
      endsAt: "2027-01-31T18:29:00.000Z",
      isActive: false,
    });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("'Show in checkout' lists a coupon for buyers to pick - off by default, sent on its own, and tagged in the list", async () => {
    const user = userEvent.setup();
    renderTab();
    await user.click(screen.getByRole("button", { name: "Edit coupon WELCOME10" }));
    const dialog = screen.getByRole("dialog", { name: "Edit coupon WELCOME10" });
    const show = within(dialog).getByRole("switch", { name: /Show in checkout/ });
    expect(show).not.toBeChecked();
    await user.click(show);
    await user.click(within(dialog).getByRole("button", { name: "Save changes" }));
    expect(updateCoupon).toHaveBeenCalledWith({ id: "cpn_1", showInCheckout: true });
  });

  it("a coupon shown at checkout says so in the list", () => {
    coupons = [coupon({ showInCheckout: true })];
    renderTab();
    expect(screen.getByText("Shown at checkout")).toBeInTheDocument();
  });

  it("saving with nothing changed sends nothing; a limit below the uses so far is refused", async () => {
    const user = userEvent.setup();
    renderTab();
    await user.click(screen.getByRole("button", { name: "Edit coupon WELCOME10" }));
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    expect(updateCoupon).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Edit coupon WELCOME10" }));
    const dialog = screen.getByRole("dialog");
    await user.clear(field(dialog, "Total uses"));
    await user.type(field(dialog, "Total uses"), "5");
    await user.click(within(dialog).getByRole("button", { name: "Save changes" }));
    expect(within(dialog).getByRole("alert")).toHaveTextContent("Already used 12 times");
    expect(updateCoupon).not.toHaveBeenCalled();
  });

  it("shows the server's reason when it refuses an edit", async () => {
    const user = userEvent.setup();
    updateCoupon.mockReturnValue({ unwrap: () => Promise.reject({ status: 400, message: "Pick paid plans only" }) });
    renderTab();
    await user.click(screen.getByRole("button", { name: "Edit coupon WELCOME10" }));
    const dialog = screen.getByRole("dialog");
    await user.click(within(dialog).getByRole("checkbox", { name: "1 Year" }));
    await user.click(within(dialog).getByRole("button", { name: "Save changes" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("Pick paid plans only");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("new coupons still start from a blank, editable form", async () => {
    const user = userEvent.setup();
    renderTab();
    await user.click(screen.getByRole("button", { name: /New coupon/ }));
    const dialog = screen.getByRole("dialog", { name: "New coupon" });
    expect(field(dialog, "Coupon code")).toHaveValue("");
    expect(field(dialog, "Coupon code")).not.toHaveAttribute("readonly");
  });
});

describe("editing an offer", () => {
  it("opens prefilled (a flat discount in rupees) and saves the changes", async () => {
    const user = userEvent.setup();
    renderTab();
    await user.click(screen.getByRole("button", { name: "Edit offer Diwali sale" }));
    const dialog = screen.getByRole("dialog", { name: "Edit offer Diwali sale" });
    expect(field(dialog, "Name")).toHaveValue("Diwali sale");
    expect(field(dialog, "Discount")).toHaveValue("100");
    expect(field(dialog, "Starts")).toHaveValue("2026-11-01T05:30");

    await user.selectOptions(within(dialog).getByLabelText("Type"), "PERCENT");
    await user.clear(field(dialog, "Discount"));
    await user.type(field(dialog, "Discount"), "15");
    await user.clear(field(dialog, "Ends"));
    await user.type(field(dialog, "Ends"), "2026-11-20T23:59");
    await user.click(within(dialog).getByRole("button", { name: "Save changes" }));
    expect(updateOffer).toHaveBeenCalledWith({ id: "off_1", discountType: "PERCENT", discountValue: 15, endsAt: "2026-11-20T18:29:00.000Z" });
  });

  it("refuses an end before the start without calling the server", async () => {
    const user = userEvent.setup();
    renderTab();
    await user.click(screen.getByRole("button", { name: "Edit offer Diwali sale" }));
    const dialog = screen.getByRole("dialog");
    await user.clear(field(dialog, "Ends"));
    await user.type(field(dialog, "Ends"), "2026-10-01T00:00");
    await user.click(within(dialog).getByRole("button", { name: "Save changes" }));
    expect(within(dialog).getByRole("alert")).toHaveTextContent("The end must be after the start");
    expect(updateOffer).not.toHaveBeenCalled();
  });

  it("the quick activate/deactivate toggle still works next to Edit", async () => {
    const user = userEvent.setup();
    renderTab();
    await user.click(screen.getByRole("button", { name: "Deactivate offer Diwali sale" }));
    expect(updateOffer).toHaveBeenCalledWith({ id: "off_1", isActive: false });
  });
});
