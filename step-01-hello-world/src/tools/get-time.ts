import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";

const getTimeInput = z.object({
	timezone: z
		.string()
		.trim()
		.max(100)
		.optional()
		.describe(
			"IANA timezone name, for example Asia/Karachi or Europe/London. Leave it out to get the time in UTC.",
		),
});

const getTimeOutput = z.object({
	timezone: z.string().describe("The timezone of local_time"),
	local_time: z.string().describe("The current date and time in that timezone"),
	utc_time: z.string().describe("The same moment in UTC, in ISO 8601 format"),
	defaulted_to_utc: z
		.boolean()
		.describe("True when no timezone was given, so UTC was used"),
});

// Returns the date and time as text, or null when the timezone doesn't exist.
function formatInTimezone(date: Date, timezone: string): string | null {
	try {
		return new Intl.DateTimeFormat("en-GB", {
			dateStyle: "full",
			timeStyle: "medium",
			timeZone: timezone,
		}).format(date);
	} catch (error) {
		// Intl throws a RangeError for an unknown timezone. Anything else is a real bug.
		if (error instanceof RangeError) return null;
		throw error;
	}
}

export function registerGetTime(server: McpServer): void {
	server.registerTool(
		"get_time",
		{
			title: "Get the current time",
			description:
				"Returns the current date and time in one timezone. Use it when the user asks what time or date it is, now or in a place. For a city, pass its IANA timezone, for example Asia/Karachi for Lahore. Without a timezone, the answer is in UTC.",
			inputSchema: getTimeInput,
			outputSchema: getTimeOutput,
			annotations: {
				readOnlyHint: true,
				destructiveHint: false,
				idempotentHint: true,
				openWorldHint: false,
			},
		},
		async ({ timezone }) => {
			const usedTimezone = timezone ?? "UTC";
			const now = new Date();
			const localTime = formatInTimezone(now, usedTimezone);

			if (localTime === null) {
				// isError tells the model that the call failed. The text tells it how to
				// fix the call, so it can try again by itself.
				return {
					isError: true,
					content: [
						{
							type: "text",
							text: `"${usedTimezone}" is not a known timezone. Use an IANA name such as Asia/Karachi or Europe/London, or leave timezone out to get UTC.`,
						},
					],
				};
			}

			// The server can't know where the user is, so it says when it used UTC.
			const note =
				timezone === undefined ? " No timezone was given, so this is UTC." : "";

			return {
				content: [
					{ type: "text", text: `It is ${localTime} (${usedTimezone}).${note}` },
				],
				structuredContent: {
					timezone: usedTimezone,
					local_time: localTime,
					utc_time: now.toISOString(),
					defaulted_to_utc: timezone === undefined,
				},
			};
		},
	);
}
