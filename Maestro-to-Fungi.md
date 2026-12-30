# We failed to port Maestro to Fungi

**Operation Mycelium · 29–30 December 2026 · Stopped with zero of the five priority apps accepted on the hosted Fungi Team.**

[Public source and portable tests](https://github.com/loftwah/mycelium-public) · [39 issues and acceptance checks](https://github.com/loftwah/mycelium-public/blob/main/issues/README.md) · [Change history](https://github.com/loftwah/mycelium-public/blob/main/CHANGES.md)

## Could a friend use the same app on Fungi?

Could you open Fungi on your phone, use the same Spin that people use on Maestro, make a wheel of your own and send it to a friend? Could that friend open the right wheel, play it and keep their own version without the developer setting anything up for them?

We never demonstrated that whole journey. We got eight smaller apps installed privately. We also got substantial parts of the original apps running on systems we controlled. **Those were two different successes. We never joined them up.**

If you want to use the apps today, use the original Maestro links below. There is no new Fungi release to install, no wallet to connect and no reason to buy credits on the strength of these results.

## Start with Spin. It explains why this mattered.

Open [the original Spin](https://spin.loftwah.com/). Imagine the group chat has spent twenty minutes deciding where to eat. Put the actual options on the wheel. Send the link before you spin so everyone can come back to the same result. If the group insists on best of three, Spin keeps score. When it’s over, save a picture of the winner or reopen the draw record.

Now leave the wheel alone and try **Quick pads → Random**. Each press plays a pad other than the one currently selected. Find a ridiculous sound and choose **Set win sound**. That sound now belongs to your wheel and slot wins on this device. Spin just turned the group’s in-joke into part of the game.

Keep playing. The effects banks leave eight Boom Bap drums under your fingers on pads 9–16. Start recording with your first hit. Use **Dub** to add another layer. Hold a pad with note repeat on, change how sounds overlap or load your own samples. There are 19 documented drum kits. One of them, Found Rhythm, turns sounds like a bouncing ball, a spoon and a chair pump into percussion. The separate **SP-16** studio lets you keep working on a beat, save projects and move kits and MIDI files between tools.

That’s why a random name picker missed the point. Someone can come to Spin for dinner, stay to play a drum machine and send a friend something they made. The original deliberately connects those activities. A faithful port has to keep the connections as well as the controls.

**What we actually proved.** In private tests we loaded all 287 original presets in two browsers, replayed eight example winners and tested saved music projects, samples and MIDI files. Those are useful results for a future developer. We never demonstrated the same experience from start to finish on the hosted Team with a second person and a phone.

## What exactly were we moving?

Maestro is the name to look for. You’ll see App Composer in older material, repository names and web addresses. For this project the reference was always the working product a person could open. Fungi was the proposed new place to run it. Mycelium was our name for the attempt.

The goal was **one for one or better**. Keep the familiar design, the little interactions, the shortcuts, the data, the sound, the output quality and the way the apps work together. If something fails, write down the exact failure. A different feature cannot make up for it. Spin and Share came first. LDraw, Paperwork and Linkarooie made up the priority five. The rest of the portfolio still mattered.

Here are the other originals. Each example describes the task that gives the app its value. The last column tells you where our evidence ends.

| Open the original | What you might use it for | How far the Fungi work got |
|---|---|---|
| [Maestro Share](https://composer.loftwah.com/share) | Find a piece of artwork, compare versions, save a collection and send the exact selection to someone who needs the right file. Creators can review new work and control what stays available. | We compared file options and source links for 3,859 entries. We downloaded four files for one artwork. We did not verify every download or the complete creator-to-recipient journey. |
| [Linkarooie](https://showcase.loftwah.com/) | Put one link in your bio. Pin your new single above your gigs, projects, social accounts and achievements. Next month change the featured release without changing the address everyone already has. | We edited a profile and reopened it after a change. Preserving the address through sign-in took a change to our own host. We used fresh sessions with the same account. A real second visitor on the Team remained untested. |
| [LDraw](https://ldraw.loftwah.com/) | Open an editable diagram or illustration, move objects, redraw an arrow and export a picture. Keep the drawing so tomorrow you can edit the objects again. | An edited drawing survived export and reopening. We also found a recovery failure inside an embedded browser. We never proved that a second person on the Team could take over the editable drawing. |
| [Paperwork](https://paperwork.loftwah.com/) | Fill in a PDF, type over a scan, add a signature and save the finished document without uploading the form. | We saved and reopened filled forms. One host blocked printing inside the app. A person could print the downloaded PDF elsewhere. That still left direct printing unresolved. |
| [Your Top Nine](https://composer.loftwah.com/share/experiences/top-nine) | Pick nine favourite albums, games or anything else. Find a picture for each square, move them around and export the poster. | The early hosted version ranked text. We later moved nine pictures between editors. The browser blocked searches to Apple and Wikidata. Someone arriving with nine ideas and no image files still couldn’t finish the intended task. |

Two distinctions matter here. **Linkarooie is a Linktree alternative.** It can run as a page of links alone. Here / there is a separate guestbook that can supply approved photos. Link Check helps inspect how a website will look when shared. Neither is a substitute for Linkarooie.

**Top Nine also exposed a difference between the requirement and the source we inspected.** The requested behaviour was for search to run automatically as you type in any square. The revision we checked searched on submission. Both the required interaction and access to actual results needed verification. Importing nine files proved neither.

## Why did we think Fungi could do this?

We had a working example. Imagine an open mic where two performers named Sam have signed up. The host needs to distinguish them, draw a running order and hand that order to whoever takes the next shift. We built a small app called Spin Draw for jobs like this.

On the managed Team, we saved a draw in the browser and reopened it. We also installed an update, checked saved work, went back to the previous version and applied the update again.

That is useful evidence for a private event tool. It explains the interest in karaoke queues, trivia, footy tipping, tournament brackets, restaurant orders and rosters. Each has a job that one person starts and another may need to continue. We did **not** establish that Fungi can safely run a restaurant, manage real staff records or operate any of those services at scale. They were ideas to investigate.

## Where the port actually broke

Think of the difference between having an app’s files on a computer and having an app that a friend can open from their account. We needed to get all the files into the Team’s project, build the right version, install it, then prove that people could use it with their own accounts and saved work. We could do parts of each step in different places.

1. **The hosted editor stopped accepting files.** Migration Map got 14 of 17 files across. The missing three told the build system how to assemble the app. Closing tabs and starting a fresh draft didn’t fix it. The editor we inspected also rejected binary files such as fonts and images. Spin depends on artwork and audio.
2. **The other routes didn’t finish the transfer.** We moved an archive to a Fungi computer and verified that it arrived intact. The Team’s project still needed to accept the contents. A Git copy request returned HTTP 403, meaning access was refused, even though the permission screen indicated read access. A separate workflow could read a project reference. When we asked it to write, Fungi explicitly said that kind of write wasn’t supported yet. We never got a provider explanation for the 403.
3. **Some familiar actions broke inside the host.** A link meant to open a particular wheel could send someone to the desktop or sign-in page. In another test the host refused a save and Spin still said it succeeded. We repaired specific cases privately. A repair on a host we control cannot tell us whether Fungi’s hosted service behaves the same way.
4. **The last test never happened.** We didn’t have a complete original installed on the intended Team for an independent person to use on a real phone. We can’t infer the outcome from a browser test using our own account.

There were three places we called “installed” in earlier updates. **Local Oyster** ran on our computer. **Our Cloudflare Oyster** ran online on infrastructure we managed. **The managed Team in Fungi Hub** was the intended destination. Oyster is the software that runs these apps. An app installed in one place did not automatically appear in either of the others.

## What we got wrong

We spent too long improving what we could run privately after the transfer failed. We should have picked one full original, moved it through the entire hosted installation process and tested it with a second person before expanding to more apps. Instead we kept producing results that answered narrower questions.

Three checks illustrate the difference. A response marked successful could still contain an error in place of an artwork preview. A drawing could open and edit correctly while recovery failed after a restart. A PDF could load online and fail the first time someone opened it offline. Testing the action a person actually depended on exposed all three problems.

## Should we try again?

**Keep using Maestro.** The originals were already available before this project. The private engineering work is worth preserving because it shows which pieces can run elsewhere and gives us exact failures to reproduce. Nobody needs to spend money, troubleshoot an account or review an unfinished demo.

**If the question is whether to try again**, the first useful answer would come from someone who knows the supported Team import process. Here’s the question we still need answered.

> How can a Team owner import a complete private app, including its source, images, fonts and audio, into a managed Fungi project, build it and install it privately? Which permission and supported method allow the project to receive those files?

We did not ask the provider to diagnose the refusal, so its underlying cause remains unknown. If a supported method becomes available and we decide to resume, prove it with **one complete Spin build**. Have a second person open a shared wheel on their phone, play a series, change the win sound, record a beat, save it and reopen it after an update. Compare the results with Maestro. That would justify further testing. Full acceptance would still require every remaining feature.

**The decision today is to leave the port parked.** We found genuine restrictions and made avoidable mistakes. We have enough evidence to explain the failure. We do not have enough to declare that a complete port will always be impossible.


## Appendix · What the eight smaller installs demonstrated

These are observations from the trial. They describe the versions installed at the time. None of the eight counted as a completed priority port.

### Spin Draw

An open-mic host pastes the performers’ names and draws a running order. If someone arrives late or needs to go later, the host can change the order and pass the saved list to whoever takes over.

We recovered a saved order and advanced a draw. Hosts still had to pass a file between them.

### Link Check

Before posting a web address, check which title, description and picture are likely to appear in the preview. The original examines the public page and checks whether the image actually loads.

The hosted experiment found two warnings in pasted HTML. That test bypassed the live page, redirects and image download. Link Check is unrelated to building a Linkarooie page.

### Your Top Nine

Make a picture grid of nine favourites. Pick any square and search for the picture you want. The brief requires automatic search in each square. The source revision we checked waited for the user to submit the search. Choose a picture or supply your own. Repeat for the other eight, rearrange the grid and export the poster.

The first hosted version ranked text. Later tests moved nine chosen pictures between editors and compared the exports. The browser blocked automatic searches to Apple and Wikidata in every slot. A person starting with an idea instead of nine files still hit a dead end.

### This or That

Play a round of paired choices. Pick one of two answers each time, see your results, then shuffle the questions or make a pack for a friend.

We cancelled a shuffle and returned to the original question. We also exported a blank pack without the previous player’s answers. We did not verify every pack and replay path.

### Pass the Phone

Play party games on one phone. Take turns answering questions or choosing winners, pass the phone on and reveal the result. In a knockout bracket, each winner advances to the next match.

We resumed a saved eight-person bracket and finished all seven matches. Replaying an earlier result could erase an unrelated semi-final. The recovery fix only covered reopening a report.

### Usage Explainer

Compare two days of service usage and see what drove the difference. Mark an estimate or exclude an item to see how the calculation changes.

The sample went from a rise of 2,760 to a fall of 540 when we excluded an estimate. We used supplied figures. We did not check an account or reconcile an invoice.

### Cut Clock

Plan the timing of a video before rendering it. Arrange shots, set their lengths, tap the beat and play the sequence to hear where the cuts fall.

Changing one shot took a six-second sequence to nine seconds. Undo restored six. This covered timing alone. We did not demonstrate the full Media Studio workflow.

### Sleeve

Keep the credits for a release and its remixes together. Pick a remix and trace it back to the original to see who made each version. Save the chain to reopen later.

We removed one address, kept all three credits and restored the link with Undo. We did not verify contributors’ identities or permission to use their work.
