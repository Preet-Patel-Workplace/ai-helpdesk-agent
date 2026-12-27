// The guides and the ticket that every demo company starts with. The company,
// its office and its rules are made up.

import { type Database, schema } from "@/db";
import { formatTicketNumber } from "./ticket-options";

// Shown on the trace page of every ticket that comes with the demo.
export const SAMPLE_FACT = "This is a sample ticket, made up for the demo";

type SampleGuide = {
  title: string;
  description: string;
  steps: string[];
  keywords: string;
};

export const SAMPLE_GUIDES: SampleGuide[] = [
  {
    title: "Outlook closes on start",
    description: "An add-in is the most common reason that Outlook closes or freezes right after it opens.",
    steps: [
      "Hold Ctrl and open Outlook, then choose Yes to start in safe mode.",
      "If Outlook stays open, go to File, Options, Add-ins.",
      "Turn off all add-ins and restart Outlook.",
      "Turn the add-ins on again one at a time to find the one that causes it.",
    ],
    keywords: "crash, crashes, crashing, freezes, email, mail, not opening, shuts down",
  },
  {
    title: "Email is not arriving or sending",
    description: "Use this when Outlook opens but new messages don't come in, or sent messages stay in the Outbox.",
    steps: [
      "Look at the bottom of the Outlook window. If it says Working Offline, open the Send / Receive tab and turn off Work Offline.",
      "Check your Junk Email folder for missing messages.",
      "Delete large messages if Outlook says that your mailbox is full.",
      "Send yourself a test message.",
    ],
    keywords: "mail, inbox, outbox, stuck, missing, receive, offline, mailbox full",
  },
  {
    title: "Locked out of your account",
    description:
      "An account locks for 30 minutes after five wrong passwords. It unlocks by itself after that time. The helpdesk can unlock it sooner.",
    steps: [
      "Wait 30 minutes without trying to sign in, because each try starts the time again.",
      "Turn off Wi-Fi on your phone if it still has your old password saved.",
      "Sign in with your usual password.",
      'If you can\'t wait, write "I am locked out" to the helpdesk.',
    ],
    keywords: "locked, unlock, sign in, login, log in, too many attempts, wrong password",
  },
  {
    title: "Forgot or change your password",
    description:
      "You can change a password that you know by yourself. If you forgot it, the helpdesk checks who you are with a code on your phone and then sends you a reset link. Nobody from IT will ever ask for your password.",
    steps: [
      "To change a password that you know, press Ctrl + Alt + Delete and choose Change a password.",
      "Use at least 14 characters. A few unrelated words work well.",
      "Update the password on your phone too.",
      'If you forgot your password, write "reset my password" to the helpdesk.',
    ],
    keywords: "reset, forgotten, expired, sign in, login, new password",
  },
  {
    title: "Printer does not print",
    description: "Most printing problems come from a stuck job or from choosing the wrong printer.",
    steps: [
      "Check that the printer is on and has paper.",
      "Open Settings, Bluetooth & devices, Printers & scanners, and choose the printer for your floor.",
      "Choose Open print queue, and cancel any job that is stuck.",
      "Restart your computer and print one page.",
      "If a job stays stuck, ask the helpdesk to clear the queue.",
    ],
    keywords: "printing, print queue, paper jam, stuck job, offline printer",
  },
  {
    title: "Wi-Fi is slow or does not connect",
    description: "Use the SampleCo-Staff network. The guest network can't reach company files.",
    steps: [
      "Check that you are connected to SampleCo-Staff and not to SampleCo-Guest.",
      "Turn Wi-Fi off, wait ten seconds, and turn it on again.",
      "Choose Forget on the SampleCo-Staff network, then connect again with your work account.",
      "Move closer to an access point, or use a network cable in a meeting room.",
    ],
    keywords: "wifi, wireless, internet, network, connection, disconnects, no internet",
  },
  {
    title: "VPN does not connect from home",
    description: "The VPN lets you open company files when you are outside the office. It needs a working internet connection.",
    steps: [
      "Open any website to check that your internet works.",
      "Close the VPN app and open it again.",
      "Sign in with your work account, and approve the message on your phone.",
      "If it stops at Connecting, restart your computer and try again.",
    ],
    keywords: "remote, working from home, tunnel, connect, company files",
  },
  {
    title: "Ask for access to a shared drive or group",
    description:
      "Shared drives such as Finance, Sales and HR hold private files. IT staff have to approve every request, and your manager may be asked to confirm it. Nobody can give themselves access.",
    steps: [
      "Write which drive or group you need, and what you need it for.",
      "The helpdesk sends your request to IT staff, who approve or reject it.",
      "Sign out and in again after the request is approved.",
    ],
    keywords: "permission, folder, finance, sales, hr, network drive, file share, access denied",
  },
  {
    title: "Laptop is slow or freezes",
    description: "A full disk, too many open programs or a waiting update can make a laptop slow.",
    steps: [
      "Save your work and restart the laptop. Shutting the lid is not a restart.",
      "Open Settings, Windows Update, and install any waiting updates.",
      "Close programs and browser tabs that you don't use.",
      "Empty the Recycle Bin, and move large files to OneDrive.",
    ],
    keywords: "computer, pc, hangs, frozen, stuck, performance, disk full",
  },
  {
    title: "External screen is not detected",
    description: "This is usually a loose cable or the wrong display setting.",
    steps: [
      "Unplug the cable at both ends and plug it in again.",
      "Turn on the screen and choose the right input with its own buttons.",
      "Press the Windows key and P together, then choose Extend.",
      "Try another cable or another port on the dock.",
    ],
    keywords: "monitor, display, second screen, dock, hdmi, black screen, no signal",
  },
  {
    title: "Teams microphone or camera does not work",
    description: "Teams often uses the wrong microphone after you plug in a headset.",
    steps: [
      "In a Teams meeting, open More, Settings, Device settings.",
      "Choose your headset under Speaker and Microphone, and your camera under Camera.",
      "Check that the camera cover is open and the headset is not muted.",
      "Leave the meeting and join again.",
    ],
    keywords: "sound, audio, mic, headset, video, meeting, can't hear, mute, webcam",
  },
  {
    title: "Report a suspicious email",
    description:
      "Don't open links or files in a message that looks wrong. If you already typed your password on a strange page, tell IT staff right away.",
    steps: [
      "Don't reply, and don't open any link or attachment.",
      "In Outlook, choose Report, then Report phishing.",
      "Delete the message.",
      "If you opened a link or typed your password, ask to talk to IT staff now.",
    ],
    keywords: "phishing, spam, scam, virus, hacked, strange message, link",
  },
  {
    title: "Install new software",
    description:
      "Approved programs are in the Company Portal app. Other programs need a licence and a safety check by IT staff.",
    steps: [
      "Open Company Portal from the Start menu.",
      "Search for the program and choose Install.",
      "If it isn't there, tell IT staff the name of the program and what you need it for.",
    ],
    keywords: "program, app, application, licence, license, download, admin rights",
  },
];

export async function addSampleGuides(database: Database, organizationId: string) {
  const rows = SAMPLE_GUIDES.map((guide) => ({ organizationId: organizationId, ...guide }));
  await database.insert(schema.guides).values(rows);
}

// A finished conversation that already waits for IT staff.
export async function addSampleTicket(
  database: Database,
  organizationId: string,
  employeeId: string,
  employeeName: string,
) {
  const number = 1000;
  const newTickets = await database
    .insert(schema.tickets)
    .values({
      organizationId: organizationId,
      number: number,
      employeeId: employeeId,
      title: "Laptop hinge is broken",
      status: "with_staff",
      category: "hardware",
      priority: "normal",
      handedOverAt: new Date(),
    })
    .returning();
  const ticketId = newTickets[0].id;

  await database.insert(schema.messages).values({
    ticketId: ticketId,
    author: "employee",
    authorName: employeeName,
    text: "The hinge of my laptop is broken and the screen falls back.",
  });
  const replies = await database
    .insert(schema.messages)
    .values({
      ticketId: ticketId,
      author: "agent",
      authorName: "Helpdesk agent",
      text: `None of our guides covers a broken hinge, so I passed ${formatTicketNumber(number)} to IT staff. They will reply here.`,
    })
    .returning();
  await database.insert(schema.agentSteps).values([
    {
      ticketId: ticketId,
      messageId: replies[0].id,
      kind: "decide",
      state: "done",
      title: "Sorted as a device problem",
      detail: "Normal priority, Desktop team",
      reason: 'The message contains "laptop".',
      facts: [SAMPLE_FACT],
    },
    {
      ticketId: ticketId,
      messageId: replies[0].id,
      kind: "act",
      state: "waiting",
      title: "Passed to IT staff",
      detail: "No guide fits this problem",
      reason: "The guides cover slow laptops and screens, but not a broken hinge.",
    },
  ]);
}
