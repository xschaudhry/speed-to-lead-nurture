# LinkedIn post: project 01 (draft, owner posts)

Attach `docs/demo.mp4` (41 sec) as a native video. Best time from your notes: Tue to Thu, 7 to 9 am EST (5 to 7 pm Pakistan).

---

a homeowner fills out a quote form at 9:40 pm

most hvac companies text back the next morning. by then they already called someone else

so i built a speed-to-lead system on n8n (portfolio project 1 of 10)

new lead comes in from the website, a facebook ad or google
claude writes a short personal text, email goes out too, owner gets an alert
all of it in under a second in my tests

no reply? it follows up at 2 hours, day 1, day 3 and day 7. never at night
they text back? follow ups stop and the owner gets pinged with what they said
they text STOP? done, that number never gets another text

the part that caught me: in code review i found a bug where if someone had 2 enquiries and said STOP on one, the other one could still text them. thats the kind of thing that gets a business number flagged. fixed it so STOP covers the number not just the lead

21 automated tests passing, all demo data (made up hvac company), not live with a real client yet

if you run a service business, how long does a new lead wait for a reply right now? honest answers welcome

#hvac #smallbusiness #automation

---

## Other openings (swap in for the first two lines)

**A.** your fastest competitor answers leads in 30 seconds. how long do you take

**B.** i timed it. a quote request to a text back in under one second. heres how

## First comment (once the repo is public)

workflows + code here if anyone wants to import them into their own n8n: [link]
