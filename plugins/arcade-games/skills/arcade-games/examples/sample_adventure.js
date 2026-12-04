/* Sample adventure (demo story, invented company): "Der geschönte Prüfbericht" / "The polished test report".
   Shows every building block: the frame story (intro), props with clues, a locked door, claims, proof steps, a waiting step and the final decision.
   t(de, en) marks a bilingual text; loc() picks one language. Course stories are written the same way. */
const GAME_KEY = 'sample-adventure';
const t = (de, en) => ({ de, en });
const loc = (o, L) => o && typeof o === 'object' ? ('de' in o && 'en' in o && Object.keys(o).length === 2 ? o[L] : Array.isArray(o) ? o.map(x => loc(x, L)) : Object.fromEntries(Object.entries(o).map(([k, v]) => [k, loc(v, L)]))) : o;
const opt = (de, en, whyDe, whyEn, ok) => ({ label: t(de, en), why: t(whyDe, whyEn), ok: !!ok });

const STORY = {
  start: 'office',
  intro: [
    t('Du bist seit drei Tagen in der Qualitätssicherung von Lumo, einem Mittelständler, der Bremssensoren für Lastenräder baut. Deine Aufgabe: Prüfberichte gegenlesen, bevor Ware das Haus verlässt.',
      'You have been in quality assurance at Lumo for three days, a mid-sized company that builds brake sensors for cargo bikes. Your job: to check test reports before goods leave the building.'),
    t('Morgen geht die bisher größte Lieferung an einen neuen Kunden. Der Prüfbericht dazu ist fertig, aber niemand will mit dir darüber reden, und die Messwerte sehen zu schön aus.',
      'Tomorrow the biggest delivery so far goes to a new customer. The test report is done, but nobody wants to talk to you about it, and the readings look too good.'),
    t('Finde heraus, was mit dem Bericht passiert ist, und sorge dafür, dass die richtige Person davon erfährt, bevor der Lastwagen kommt.',
      'Find out what happened to the report, and make sure the right person hears about it before the lorry arrives.'),
  ],
  outro: t('Die Lieferung wird verschoben und neu gemessen. Der Kunde ist verärgert, aber er bleibt.', 'The delivery is postponed and measured again. The customer is annoyed, but stays.'),
  goals: [
    { until: 'badge', text: t('Jemand im Büro hat die Messung gemacht.', 'Someone in the office did the measuring.') },
    { until: 'rawdata', text: t('Ein Bericht ist nur eine Zusammenfassung. Wo liegen die Messungen selbst?', 'A report is only a summary. Where are the measurements themselves?') },
    { until: 'brandt', text: t('Wer hatte ein Interesse an einem glatten Bericht? Um diese Zeit trinkt er Kaffee.', 'Who had an interest in a smooth report? At this hour he drinks coffee.') },
    { until: 'win', text: t('Wer kann die Lieferung noch anhalten? Sie wird fragen, warum du damit zu ihr kommst.', 'Who can still stop the delivery? She will ask why you bring this to her.') },
  ],
  items: {
    report: { icon: '📄', name: t('Prüfbericht', 'Test report'), look: t('Zwölf Messungen, alle im grünen Bereich. Auffällig glatt.', 'Twelve measurements, all in the green. Suspiciously smooth.') },
    badge: { icon: '🪪', name: t('Zugangskarte', 'Access card'), look: t('Miras Karte für den Serverraum.', "Mira's card for the server room.") },
    code: { icon: '📘', name: t('Verhaltenskodex', 'Code of conduct'), look: t('Bedenken zuerst intern melden: der Führungskraft, sonst der Compliance-Stelle.', 'Raise concerns internally first: with your manager, otherwise with compliance.') },
    rawdata: { icon: '💾', name: t('Rohdaten', 'Raw data'), look: t('Vierzehn Messungen, zwei davon über dem Grenzwert. Im Bericht stehen nur zwölf.', 'Fourteen measurements, two of them above the limit. The report shows only twelve.') },
    log: { icon: '🧾', name: t('Zugriffsprotokoll', 'Access log'), look: t('Zeigt, wann die zwei Messungen aus dem Bericht entfernt wurden.', 'Shows when the two measurements were removed from the report.') },
  },
  rooms: [
    { id: 'office', name: t('Büro', 'Office'), tint: 0,
      props: [
        { id: 'doorCanteen', kind: 'door', x: 90, y: 70, name: t('Kantine', 'Canteen'), to: 'canteen' },
        { id: 'printer', kind: 'printer', x: 215, y: 80, name: t('Drucker', 'Printer'), gives: 'report', look: t('Im Ausgabefach liegt nichts mehr.', 'The tray is empty now.') },
        { id: 'desk', kind: 'desk', x: 335, y: 85, name: t('Dein Schreibtisch', 'Your desk'), look: t('Ein Willkommenskaktus und 214 ungelesene Mails.', 'A welcome cactus and 214 unread mails.') },
        { id: 'doorServer', kind: 'door', x: 440, y: 70, name: t('Serverraum', 'Server room'), to: 'server', needs: 'badge', locked: t('Verschlossen. Du brauchst eine Zugangskarte.', 'Locked. You need an access card.') },
        { id: 'doorBoss', kind: 'door', x: 570, y: 70, name: t('Chefbüro', 'Director'), to: 'boss', needs: 'rawdata', locked: t('Ohne Beleg brauchst du dort nicht anzuklopfen.', 'No point knocking there without proof.') },
      ],
      people: [
        { id: 'mira', name: t('Mira, Entwicklung', 'Mira, engineering'), x: 250, y: 290, color: '#12b5a6', hat: 1,
          done: t('Ich drücke dir die Daumen.', 'Fingers crossed.'),
          steps: [
            { say: t('Du bist die Neue aus der QS? Dann frag besser nicht nach dem Bericht für morgen.', 'You are the new one from QA? Then better not ask about the report for tomorrow.') },
            { claim: t('„Ich habe nur gemessen. Was der Vertrieb aus meinen Zahlen macht, ist nicht meine Verantwortung.“', '"I only measured. What sales does with my numbers is not my responsibility."'),
              options: [
                opt('Du weißt, was mit deinen Zahlen passiert. Damit trägst du es mit.', 'You know what happens to your numbers. That makes it yours too.', 'Verantwortung hängt an Wissen und Einfluss. Wer weiß, dass seine Daten verfälscht werden, und etwas tun kann, ist nicht unbeteiligt.', 'Responsibility follows knowledge and influence. Whoever knows the data are being distorted and can act is not uninvolved.', true),
                opt('Stimmt. Verantwortlich ist, wer den Bericht unterschreibt.', 'True. Whoever signs the report is responsible.', 'Die Unterschrift bündelt Verantwortung, sie nimmt sie den anderen aber nicht ab.', 'The signature concentrates responsibility, but it does not take it away from the others.'),
                opt('Stimmt. Dafür gibt es schließlich die Geschäftsführung.', 'True. That is what management is for.', 'Die Verantwortung der Leitung ersetzt nicht die der Einzelnen. Beides besteht nebeneinander.', "Management's responsibility does not replace that of individuals. Both exist side by side."),
              ],
              reply: t('Hm. Die Rohdaten liegen auf dem Messserver. Nimm meine Karte.', 'Hm. The raw data are on the measurement server. Take my card.'), gives: 'badge' },
            { wait: 'rawdata', text: t('Sieh dir erst die Rohdaten an. Dann reden wir weiter.', 'Look at the raw data first. Then we talk.') },
            { say: t('Zwei Messungen fehlen, ich wusste es. Wenn du damit nach oben gehst, stehe ich dazu.', 'Two measurements are missing, I knew it. If you take this upstairs, I will stand by it.'), sets: 'mira' },
          ] },
      ] },
    { id: 'canteen', name: t('Kantine', 'Canteen'), tint: 1,
      props: [
        { id: 'doorOffice', kind: 'door', x: 90, y: 70, name: t('Büro', 'Office'), to: 'office' },
        { id: 'coffee', kind: 'coffee', x: 230, y: 80, name: t('Kaffeemaschine', 'Coffee machine'), look: t('„Bitte entkalken.“ Seit März.', '"Please descale." Since March.') },
        { id: 'notice', kind: 'board', x: 400, y: 70, name: t('Schwarzes Brett', 'Notice board'), gives: 'code', look: t('Yogakurs, Sommerfest und ein Loch, wo der Kodex hing.', 'Yoga class, summer party and a gap where the code used to hang.') },
        { id: 'plant', kind: 'plant', x: 545, y: 85, name: t('Pflanze', 'Plant'), look: t('Sie lebt von verschüttetem Kaffee.', 'It lives on spilled coffee.') },
        { id: 'table', kind: 'table', x: 180, y: 330, name: t('Stehtisch', 'High table'), look: t('Zwei Tassen. Eine davon ist deine, behauptet niemand.', 'Two cups. Nobody claims either.') },
      ],
      people: [
        { id: 'brandt', name: t('Herr Brandt, Vertrieb', 'Mr Brandt, sales'), x: 400, y: 290, color: '#e0468a', hat: 0,
          done: t('Ich sage der Chefin, dass ich es angeordnet habe.', 'I will tell the director that I ordered it.'),
          steps: [
            { claim: t('„Der Kunde will morgen seine Sensoren. Zwei Ausreißer in einer Messreihe schaden niemandem.“', '"The customer wants the sensors tomorrow. Two outliers in a series harm nobody."'),
              options: [
                opt('Ob sie schaden, entscheidet der Kunde. Dafür braucht er alle Werte.', 'Whether they harm is for the customer to decide. For that he needs all values.', 'Der Kunde verlässt sich auf den Bericht. Wer Werte weglässt, nimmt ihm die Entscheidung ab, ohne dass er es weiß.', 'The customer relies on the report. Leaving values out takes the decision away from him without his knowing.', true),
                opt('Mag sein. Aber wenn es auffliegt, verlieren wir den Kunden.', 'Maybe. But if it comes out, we lose the customer.', 'Richtiges Ergebnis, falscher Grund. Die Täuschung wäre auch dann falsch, wenn sie nie auffliegt.', 'Right result, wrong reason. The deception would be wrong even if it never came out.'),
                opt('Stimmt, zwei von vierzehn fallen statistisch nicht ins Gewicht.', 'True, two out of fourteen do not matter statistically.', 'Ob ein Ausreißer unbeachtlich ist, muss offen begründet werden. Löschen ist keine Begründung.', 'Whether an outlier can be ignored must be argued openly. Deleting is not an argument.'),
              ],
              reply: t('Sie klingen wie unsere Compliance-Schulung.', 'You sound like our compliance training.') },
            { claim: t('„Wenn Sie das melden, sind Sie illoyal. Wir sind hier ein Team.“', '"If you report this, you are disloyal. We are a team here."'),
              options: [
                opt('Loyal bin ich dem Unternehmen. Ein Rückruf träfe uns alle.', 'My loyalty is to the company. A recall would hit all of us.', 'Loyalität gilt dem Unternehmen und seinen Regeln, nicht dem Fehler eines Kollegen. Wer meldet, schützt das Unternehmen.', "Loyalty is owed to the company and its rules, not to a colleague's mistake. Reporting protects the company.", true),
                opt('Ich melde es anonym einer Behörde, dann trifft es hier keinen.', 'I will report it anonymously to an authority, then nobody here gets hurt.', 'Der erste Weg führt nach innen. Nach außen geht man erst, wenn intern nichts geschieht oder Gefahr unmittelbar droht.', 'The first route is internal. You go outside only when nothing happens inside or danger is imminent.'),
                opt('Loyal bin ich Ihnen. Deshalb sage ich es nur Ihnen und sonst keinem.', 'My loyalty is to you. So I tell only you and nobody else.', 'Loyalität zu einer Person endet dort, wo sie dem Unternehmen und Dritten schadet. Schweigen hält den Fehler am Leben.', 'Loyalty to a person ends where it harms the company and third parties. Silence keeps the fault alive.'),
              ],
              reply: t('Schön geredet. Zeigen Sie mir erst, dass an dem Bericht wirklich etwas faul ist.', 'Nicely put. First show me that something is really wrong with the report.') },
            { needs: 'rawdata', ask: t('Ohne Beleg rede ich nicht weiter. Der Bericht ist sauber.', 'No proof, no talk. The report is clean.'),
              prompt: t('Womit belegst du, dass der Bericht geschönt wurde?', 'What proves that the report was polished?'),
              why: t('Nur die Rohdaten zeigen, dass zwei Messungen fehlen. Alles andere zeigt das Ergebnis oder den Weg, nicht die Lücke.', 'Only the raw data show that two measurements are missing. Everything else shows the result or the route, not the gap.'),
              reply: t('Vierzehn. Ich hatte nur gesagt, der Bericht soll „aufgeräumt“ aussehen.', 'Fourteen. I only said the report should look "tidy".'), sets: 'brandt' },
          ] },
      ] },
    { id: 'server', name: t('Serverraum', 'Server room'), tint: 2,
      props: [
        { id: 'doorOffice2', kind: 'door', x: 440, y: 70, name: t('Büro', 'Office'), to: 'office' },
        { id: 'rack', kind: 'server', x: 180, y: 85, name: t('Messserver', 'Measurement server'), gives: 'rawdata', look: t('Er summt zufrieden. Die Rohdaten hast du schon.', 'It hums contentedly. You already have the raw data.') },
        { id: 'rack2', kind: 'server', x: 290, y: 85, name: t('Mailserver', 'Mail server'), look: t('214 ungelesene Mails wohnen hier.', '214 unread mails live here.') },
        { id: 'boxes', kind: 'box', x: 570, y: 100, name: t('Kartons', 'Boxes'), look: t('Kabel. Sehr viele Kabel. Keines passt.', 'Cables. Lots of cables. None of them fits.') },
      ],
      people: [
        { id: 'kim', name: t('Kim, IT', 'Kim, IT'), x: 420, y: 300, color: '#3d7bff', hat: 2,
          done: t('Das Protokoll ist gesichert. Mehr mache ich damit nicht.', 'The log is secured. I will do nothing else with it.'),
          steps: [
            { wait: 'rawdata', text: t('Der Messserver steht links. Fass nur an, was du verstehst.', 'The measurement server is on the left. Only touch what you understand.') },
            { claim: t('„Im Protokoll steht, wer die zwei Werte gelöscht hat. Soll ich den Namen gleich an alle mailen?“', '"The log shows who deleted the two values. Shall I mail the name to everyone right away?"'),
              options: [
                opt('Nein. Erst an die zuständige Stelle, und die Person wird angehört.', 'No. First to those in charge, and the person gets a hearing.', 'Offenheit gilt gegenüber den Zuständigen. Ein Rundmail-Pranger verurteilt jemanden, bevor er sich äußern konnte.', 'Openness is owed to those in charge. A mass mail condemns someone before they could respond.', true),
                opt('Ja. Wer so etwas tut, muss vor allen dazu stehen.', 'Yes. Whoever does this must own up in front of everyone.', 'Offenheit muss zum Zweck passen und fair bleiben. Aufklären sollen die Zuständigen, nicht der Flurfunk.', 'Openness must fit the purpose and stay fair. Clearing it up is for those in charge, not for the grapevine.'),
                opt('Nein. Wir heben es auf und warten, ob jemand danach fragt.', 'No. We keep it and wait until someone asks.', 'Wer vom Fehler weiß und den Beleg zurückhält, deckt ihn mit. Die zuständige Stelle muss es jetzt erfahren.', 'Whoever knows of the fault and holds back the proof helps cover it. Those in charge must learn of it now.'),
              ],
              reply: t('Vernünftig. Hier ist eine Kopie für die Geschäftsführung.', 'Sensible. Here is a copy for management.'), gives: 'log' },
          ] },
      ] },
    { id: 'boss', name: t('Chefbüro', "Director's office"), tint: 3,
      props: [
        { id: 'doorOffice3', kind: 'door', x: 570, y: 70, name: t('Büro', 'Office'), to: 'office' },
        { id: 'shelf', kind: 'shelf', x: 150, y: 80, name: t('Regal', 'Shelf'), look: t('Pokale für „Lieferant des Jahres“. Der letzte ist von vorletztem Jahr.', '"Supplier of the year" trophies. The latest is from the year before last.') },
        { id: 'bossDesk', kind: 'desk', x: 330, y: 85, name: t('Schreibtisch', 'Desk'), look: t('Aufgeräumt. Fast so aufgeräumt wie der Prüfbericht.', 'Tidy. Almost as tidy as the test report.') },
        { id: 'bossPlant', kind: 'plant', x: 450, y: 85, name: t('Pflanze', 'Plant'), look: t('Echt. Hier oben wird gegossen.', 'Real. Up here, plants get watered.') },
      ],
      people: [
        { id: 'aydin', name: t('Dr. Aydin, Geschäftsführerin', 'Dr Aydin, managing director'), x: 320, y: 290, color: '#c9a227', hat: null,
          done: t('Danke. Das war unbequem und richtig.', 'Thank you. That was uncomfortable and right.'),
          steps: [
            { say: t('Sie sind seit drei Tagen hier und stehen schon in meinem Büro. Ich höre.', 'You have been here three days and already stand in my office. I am listening.') },
            { needs: 'code', ask: t('Warum kommen Sie damit zu mir und nicht zu Ihrem Teamleiter? Darauf will ich eine Antwort, die nicht von Ihnen stammt.', 'Why do you bring this to me and not to your team lead? I want an answer that is not just yours.'),
              prompt: t('Worauf stützt du, dass du diesen Weg gehen darfst?', 'What supports your taking this route?'),
              why: t('Der Verhaltenskodex nennt den internen Meldeweg. Die anderen Hinweise belegen den Fehler, aber nicht dein Vorgehen.', 'The code of conduct names the internal reporting route. The other clues prove the fault, but not your procedure.'),
              reply: t('Unser eigener Kodex. Gut, dass ihn jemand liest.', 'Our own code. Good that somebody reads it.') },
            { claim: t('„Die Lieferung ist für morgen zugesagt. Was schlagen Sie vor?“', '"The delivery is promised for tomorrow. What do you suggest?"'),
              options: [
                opt('Lieferung anhalten, den Kunden informieren, neu messen.', 'Hold the delivery, inform the customer, measure again.', 'So entscheidet der Kunde mit vollständigen Daten, und niemand fährt mit einem ungeprüften Risiko.', 'This way the customer decides with complete data, and nobody rides with an unchecked risk.', true),
                opt('Liefern und parallel neu messen. Ist die Messung gut, war nichts.', 'Ship and measure again in parallel. If the result is good, nothing happened.', 'Bis das Ergebnis da ist, trägt der Kunde ein Risiko, von dem er nichts weiß.', 'Until the result is in, the customer carries a risk he does not know about.'),
                opt('Liefern und die zwei Werte im Anhang des Berichts nachtragen.', 'Ship and add the two values in the appendix of the report.', 'Formal offengelegt, praktisch versteckt. Der Kunde muss vor der Abnahme erkennen können, worum es geht.', 'Formally disclosed, practically hidden. The customer must be able to see the issue before accepting.'),
              ],
              reply: t('Einverstanden. Ich rufe den Kunden selbst an.', 'Agreed. I will call the customer myself.'), win: true },
          ] },
      ] },
  ],
};
const DATA = {
  en: { title: 'The Polished Report', subtitle: 'Sample adventure · responsibility in the company', keys: 'tap or arrows · space acts', story: loc(STORY, 'en') },
  de: { title: 'Der geschönte Prüfbericht', subtitle: 'Beispiel-Adventure · Verantwortung im Unternehmen', keys: 'tippen oder Pfeile · Leertaste handelt', story: loc(STORY, 'de') },
};
