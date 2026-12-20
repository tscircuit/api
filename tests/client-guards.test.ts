import { afterEach, expect, test } from "bun:test"
import { TscircuitApiClient } from "lib"

const originalApiKey = process.env.TSCIRCUIT_API_KEY

afterEach(() => {
  if (originalApiKey === undefined) {
    delete process.env.TSCIRCUIT_API_KEY
  } else {
    process.env.TSCIRCUIT_API_KEY = originalApiKey
  }
})

test("TscircuitApiClient accepts zero arguments when TSCIRCUIT_API_KEY is set and rejects blank keys", () => {
  process.env.TSCIRCUIT_API_KEY = "env-secret-key"
  expect(() => new TscircuitApiClient()).not.toThrow()

  process.env.TSCIRCUIT_API_KEY = "   "
  expect(() => new TscircuitApiClient()).toThrow("TSCIRCUIT_API_KEY is not set")
  expect(() => new TscircuitApiClient({ apiKey: "   " })).toThrow(
    "TSCIRCUIT_API_KEY is not set",
  )
})

test("datasheets.get rejects calls missing both datasheet_id and chip_name", async () => {
  const client = new TscircuitApiClient({
    apiKey: "test-key",
    baseUrl: "http://127.0.0.1:1",
  })
  await expect(client.datasheets.get({})).rejects.toThrow(
    "Either datasheet_id or chip_name must be provided",
  )
})

test("datasheets.findCreateWait does not re-create an existing processing datasheet", async () => {
  let getCount = 0
  let createCount = 0
  const server = Bun.serve({
    port: 0,
    fetch(req) {
      const url = new URL(req.url)
      if (url.pathname.endsWith("/datasheets/get")) {
        getCount++
        return Response.json({
          datasheet: {
            datasheet_id: "ds_1",
            chip_name: "ExistingChip",
            pin_information:
              getCount >= 2 ? [{ pin_number: "1", name: "VCC" }] : null,
          },
        })
      }
      if (url.pathname.endsWith("/datasheets/create")) {
        createCount++
        return Response.json({
          datasheet: {
            datasheet_id: "ds_dup",
            chip_name: "ExistingChip",
            pin_information: null,
          },
        })
      }
      return new Response("Not Found", { status: 404 })
    },
  })

  try {
    const client = new TscircuitApiClient({
      apiKey: "test-key",
      baseUrl: server.url.toString(),
    })
    const result = await client.datasheets.findCreateWait({
      chip_name: "ExistingChip",
    })
    expect(result.chip_name).toBe("ExistingChip")
    expect(result.pin_information).toHaveLength(1)
    expect(createCount).toBe(0)
  } finally {
    server.stop(true)
  }
})
