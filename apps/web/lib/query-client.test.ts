import { LIBRARY_QUERY_KEY, queryClient, removeBooksFromLibraryCache } from "@/lib/query-client"

it("drops deleted books from the cached library and refetches the loans and dashboard they change", () => {
  queryClient.setQueryData([...LIBRARY_QUERY_KEY, "all"], [{ olid: "OL1M" }, { olid: "OL2M" }])
  const invalidate = jest.spyOn(queryClient, "invalidateQueries")
  removeBooksFromLibraryCache([1])
  expect(queryClient.getQueryData([...LIBRARY_QUERY_KEY, "all"])).toEqual([{ olid: "OL2M" }])
  const keys = invalidate.mock.calls.map(([f]) => f?.queryKey)
  expect(keys).toEqual(expect.arrayContaining([["admin-loans"], ["dashboard"]]))
})
