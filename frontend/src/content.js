import { site } from './site.js';

// Page text. Start a line with "## " for a heading or "- " for a list. Leave a blank line between blocks.
// The rules, terms and privacy pages are a starting draft. Have a lawyer check them before launch.

export const pages = {
  rules: {
    title: 'Community rules',
    body: `
These rules are short because we enforce them. Breaking one can get your account paused or banned.

## You must be 18 or older

No one under 18 may use ${site.name}, or appear on camera, even with a parent in the room. If someone looks under 18, end the call and report it.

## Keep your clothes on

No nudity, sexual acts or sexual requests. This includes showing pictures or videos of them.

## Treat people as people

- No threats, violence, weapons or self-harm on camera
- No hate or insults about religion, caste, race, gender, sexuality, disability or nationality
- No pressure to share contact details, move to another app or stay on a call

## Don't record

Recording or taking screenshots of someone without their clear permission is not allowed, and is a crime in many places. The only exception is the picture our report form can attach as proof.

## No selling, no scams

Don't ask for money, sell anything, advertise, play recorded video or pretend to be someone else.
`,
  },
  safety: {
    title: 'Safety',
    body: `
You will be talking to people we have not met either. Here is what we do, and what we can't do.

## What we do

- Everyone gives a date of birth and accepts the rules before joining
- New faces start blurred, and you decide when to look
- Your device checks the other person's video for nudity and ends the call if it finds any. The check runs on your phone or computer, so the video isn't sent to us
- Reporting or blocking someone ends the call at once, and you won't be matched with them again
- An account reported by several different people is paused automatically and reviewed by a person

## What we can't do

We don't check identity documents, so someone could lie about their age or name. Automatic checks miss things. The other person could record you with another device. Only show and say what you would be comfortable seeing shared.

## Protect yourself

- Never share your full name, address, workplace, phone number, passwords or one-time codes
- Never send money, whatever the story is
- Check what is visible behind you
- If anyone threatens to share pictures of you, don't pay. Save the proof, report them here and tell the police

## Get help

If you or someone else is in danger, call your local emergency number. In India that is 112. To report harm to a child in India, call Childline on 1098. Online blackmail and fraud can be reported at cybercrime.gov.in or by calling 1930.
`,
  },
  help: {
    title: 'Help',
    body: `
## The camera or microphone doesn't start

Your browser has to allow both. Tap the icon beside the web address, open Permissions and set Camera and Microphone to Allow. If you opened the link inside another app, such as Instagram, open it in Chrome or Safari instead.

## I keep waiting and nobody appears

Set the country to Anywhere and remove your topics. Both narrow the search.

## The video couldn't connect

Some office, school and hotel networks block video calls. Try mobile data or another Wi-Fi.

## Why was my account paused?

Several people reported it, or a moderator found that a rule was broken. If you think this is a mistake, try to log in and choose Send an appeal.

## How do I delete my account?

Open Account from the call screen and choose Delete account. The privacy policy explains what is kept, and for how long.
`,
  },
  privacy: {
    title: 'Privacy policy',
    body: `
Last updated ${site.updated}. ${site.name} is run by ${site.operator}, ${site.address}.

## Calls are not recorded

We don't record or store video, audio or text chat. Video and audio are encrypted between the two devices. They travel directly between them, or through a relay that passes the encrypted data along and can't see it. On a direct connection, the other person's device can technically learn your IP address, which shows your rough location.

## What we store

- Your account: email, a protected form of your password, name, date of birth, country and topics
- Records of use: when you joined and logged in, your IP address, and which accounts were in a call together and when
- Reports: the reason, any note, and one picture if the person reporting chose to attach it
- Two cookies: one keeps you logged in, and one holds a random number that identifies your browser for a year. The second helps us notice banned people signing up again
- Appeals: what you write to us if you disagree with a decision

## What the other person sees

Your name, your country, your local time and any topic you both chose. Never your email, age or date of birth.

## Why we keep it, and how long

We use this information to run the service, keep people safe and meet legal duties. Call records, reports and deleted accounts are erased after 180 days, unless the law requires us to keep them longer. We give information to the police or a court when the law requires it.

## Companies that help us

Neon stores our database. Resend delivers our emails, so it receives your name and email address. Cloudflare relays calls and checks that new accounts are created by people, so it receives your IP address.

## Ads

Ads may appear on our home page and guides, never on the call screen. If they do, Google and its partners may use cookies to choose and measure them. Where the law requires it, you will be asked first. You can manage this at adssettings.google.com.

## Your choices

You can see and change your details in Account, or delete the account. To ask for a copy or raise a concern, write to ${site.supportEmail}.

## Grievance officer

${site.grievanceOfficer}, ${site.grievanceEmail}, ${site.address}. Complaints are acknowledged within 24 hours.
`,
  },
  terms: {
    title: 'Terms of use',
    body: `
Last updated ${site.updated}. By using ${site.name} you agree to these terms with ${site.operator}, ${site.address}.

## Who can use it

You must be 18 or older, allowed to use the service where you live, and not previously banned. One account per person.

## Your responsibility

You are responsible for what you show, say and send. You must follow the community rules and the law. Unlawful content includes anything obscene, that harms children, invades someone's privacy, impersonates someone or threatens anyone.

## What we may do

We may end calls, remove content, and pause or close accounts that break these terms. We may report serious matters to the police. You can appeal from the log in page.

## What we don't promise

The people you meet are not our employees and we don't check who they are. The service is provided as it is, and may stop or change. To the extent the law allows, we are not responsible for what other users do.

## Complaints and law

Send complaints to ${site.grievanceOfficer} at ${site.grievanceEmail}. These terms follow the laws of India.
`,
  },
};

export const guides = [
  {
    slug: 'what-to-say-first',
    title: 'What to say in the first ten seconds',
    summary: 'Asking "where are you from?" is fine. These questions get a better answer.',
    body: `
Most random calls end within seconds, usually because both people are waiting for the other to begin. Going first is most of the skill.

## Start with something you can both see

On ${site.name} you both see each other's local time, so use it. "It's two in the morning there, why are you awake?" works better than "hi", because it can only be asked of this person, right now.

## Ask for a small story

Questions with a one-word answer put the work back on you. Compare these:

- Instead of "what do you do?", try "what was the best part of your day?"
- Instead of "do you like music?", try "what did you play last?"
- Instead of "how's the weather?", try "what does the street outside your window sound like?"

## Offer something too

After they answer, give a little of your own before the next question. Two questions in a row feels like a chat. Five feels like an interview.

## Leave kindly

If it isn't working, say "nice meeting you, have a good night" and move on. It takes two seconds, and the next person they meet gets a better version of them.
`,
  },
  {
    slug: 'look-good-on-any-camera',
    title: 'Look clear on any phone camera',
    summary: 'Better light and sound cost nothing and take one minute.',
    body: `
People stay longer when they can see your eyes and hear you clearly. You don't need new equipment for either.

## Face the light

Sit facing a window or lamp, not with it behind you. A bright background makes the camera darken your face. At night, a lamp pointed at the wall in front of you gives soft, even light.

## Raise the phone

Rest it on a few books so the lens is level with your eyes. A steady phone also saves data, because a shaking picture is harder to compress.

## Wipe the lens

A phone lens spends its day in a pocket or a hand. One wipe with a soft cloth often helps more than any setting.

## Fix the echo

Hard, empty rooms echo. Move to a room with curtains, a bed or a sofa, or use the earphones that came with your phone. Earphones also stop the other person hearing themselves.

## Check behind you

Look for anything that shows your address, workplace or family, such as letters, uniforms, certificates and photos.
`,
  },
  {
    slug: 'talk-across-languages',
    title: "Talking when you don't share a language",
    summary: 'A few habits that make a mixed-language call enjoyable.',
    body: `
Some of the most memorable calls happen with very few shared words. A little patience replaces a lot of grammar.

## Slow down, don't get louder

Leave a short gap between sentences. Choose common words, and avoid phrases that mean something other than what they say.

## Use the chat box

Many people read a second language better than they hear it. Type names, places and numbers. They can also be copied into a translation app.

## Show things

Hold up your tea, your guitar or the view from your window. Ask "what is this called for you?" and learn the word. Teaching someone a word is one of the quickest ways to make both people laugh.

## Learn five words

Hello, thank you, good, delicious and goodbye, in the language of the country you hope to meet. People remember who tried.
`,
  },
  {
    slug: 'spot-a-scam',
    title: 'Spot a video chat scam before it starts',
    summary: 'The common patterns, and what to do if someone threatens you.',
    body: `
Most people you meet are simply curious. A few are working from a script. The scripts repeat, so they are easy to recognise once you know them.

## Signs to end the call

- They want to move to another app within a minute or two
- Their video looks looped, or their lips don't match the sound
- They turn the conversation sexual quickly and ask you to join in
- They mention an investment, a gift, a visa or a sudden emergency
- They ask for a code that was just sent to your phone

## Why they rush

Pressure stops you thinking. Anyone honest will still be honest tomorrow, so "I never do that on a first call" costs you nothing.

## If someone threatens to share a video of you

Don't pay. Paying usually brings another demand. Stop replying, keep screenshots of the messages and usernames, and report the person here. Then tell the police. In India you can call 1930 or use cybercrime.gov.in. Tell someone you trust as well. This happens to many people, and it is not your fault.
`,
  },
];
