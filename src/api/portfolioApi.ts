import { baseApi } from "./baseApi";
import type { FundsDto, HoldingDto, OrderDto, PositionDto } from "./types";

export const portfolioApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getPositions: builder.query<PositionDto[], void>({
      query: () => "/portfolio/positions",
      providesTags: ["Portfolio"],
    }),
    getHoldings: builder.query<HoldingDto[], void>({
      query: () => "/portfolio/holdings",
      providesTags: ["Portfolio"],
    }),
    getOrders: builder.query<OrderDto[], void>({
      query: () => "/portfolio/orders",
      providesTags: ["Portfolio"],
    }),
    getFunds: builder.query<FundsDto, void>({
      query: () => "/portfolio/funds",
      providesTags: ["Portfolio"],
    }),
  }),
});

export const { useGetPositionsQuery, useGetHoldingsQuery, useGetOrdersQuery, useGetFundsQuery } =
  portfolioApi;
