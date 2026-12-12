const menuToggle = document.getElementById("menuToggle");
const mainNav = document.getElementById("mainNav");
let publicEventTypes = [];
let publicGalleryItems = [];

function getViewFromHash(hash) {
    if (/^#(?:gallery|event-category)\/[a-z0-9-]+$/i.test(hash)) return "gallery";
    const targetId = hash.replace(/^#/, "");
    const target = document.getElementById(targetId);
    if (target?.dataset.view) return target.dataset.view;
    return targetId === "top" ? "home" : null;
}

function getGalleryCategorySlug(hash) {
    return hash.match(/^#(?:gallery|event-category)\/([a-z0-9-]+)$/i)?.[1] || "";
}

function showView(view) {
    document.querySelectorAll("main [data-view]").forEach((section) => {
        section.hidden = section.dataset.view !== view;
    });

    if (view === "gallery") {
        renderGalleryPage(getGalleryCategorySlug(window.location.hash));
    }

    document.getElementById("siteFooter").hidden = view === "home";
    document.body.dataset.view = view;

    mainNav?.querySelectorAll('a[href^="#"]').forEach((link) => {
        const linkView = getViewFromHash(link.getAttribute("href"));
        const activeView = view;
        if (linkView === activeView) link.setAttribute("aria-current", "page");
        else link.removeAttribute("aria-current");
    });
}

function closeMenu() {
    mainNav?.classList.remove("open");
    menuToggle?.classList.remove("active");
    menuToggle?.setAttribute("aria-expanded", "false");
    menuToggle?.setAttribute("aria-label", "Open navigation");
    document.body.classList.remove("menu-open");
}

menuToggle?.addEventListener("click", () => {
    const open = mainNav.classList.toggle("open");
    menuToggle.classList.toggle("active", open);
    menuToggle.setAttribute("aria-expanded", String(open));
    menuToggle.setAttribute("aria-label", open ? "Close navigation" : "Open navigation");
    document.body.classList.toggle("menu-open", open);
});

document.addEventListener("click", (event) => {
    const link = event.target.closest('a[href^="#"]');
    if (!link) return;

    const hash = link.getAttribute("href");
    const view = getViewFromHash(hash);
    if (!view) return;

    event.preventDefault();
    if (window.location.hash !== hash) {
        window.history.pushState(null, "", hash);
    }
    showView(view);
    closeMenu();
    window.scrollTo({ top: 0, behavior: "smooth" });
});

function restoreViewFromLocation() {
    showView(getViewFromHash(window.location.hash) || "home");
    window.scrollTo(0, 0);
}

window.addEventListener("popstate", restoreViewFromLocation);
window.addEventListener("hashchange", restoreViewFromLocation);
showView(getViewFromHash(window.location.hash) || "home");

const revealObserver = "IntersectionObserver" in window
    ? new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
            if (entry.isIntersecting) {
                entry.target.classList.add("visible");
                revealObserver.unobserve(entry.target);
            }
        });
    }, { threshold: 0.12 })
    : null;

document.querySelectorAll(".reveal").forEach((element) => {
    if (revealObserver) revealObserver.observe(element);
    else element.classList.add("visible");
});

const defaultSettings = {
    hero_kicker: "DJ • MC • SOUND",
    hero_title: "THE DJ THAT SURPASSES THE BEST",
    hero_description: "Professional DJ entertainment, MC hosting, and sound systems for every occasion.",
    hero_image_path: "gallery/photo.png",
    whatsapp_number: "254792523556",
    contact_email: "",
    social_links: {
        HearThis: "https://hearthis.at/borris-b/",
        YouTube: "https://youtube.com/@borich254?si=z47JoSsP-Ovc5d53",
        TikTok: "https://www.tiktok.com/@djborich?_r=1&_t=ZS-9C86LENeaS0",
        Facebook: "https://www.facebook.com/share/1LxXSKZQFy/?mibextid=wwXIfr"
    }
};

const defaultEventTypes = [
    { slug: "weddings", title: "Weddings", description: "A thoughtful soundtrack for your ceremony and reception, with music and hosting shaped around your day.", image_path: "mc.jpeg" },
    { slug: "ruracio", title: "Ruracio", description: "Bring family and friends together with music, sound, and confident hosting for your ruracio celebration.", image_path: "WhatsApp Image 2026-12-11 at 4.10.43 PM.jpeg" },
    { slug: "night-parties", title: "Night Parties", description: "Keep the dance floor moving with high-energy mixes and a sound setup suited to your venue.", image_path: "255c3c79-04ab-43fc-81c4-85c4ac721187.png" },
    { slug: "concerts", title: "Concerts", description: "Professional sound and DJ sets to keep the crowd engaged between live performances.", image_path: "sound system.jpeg" },
    { slug: "club-nights", title: "Club Nights", description: "Seamless mixes and club-ready energy shaped around your crowd and music direction.", image_path: "dj.jpeg" },
    { slug: "trip-dj", title: "Trip DJ", description: "Take the music on the road with portable DJ equipment for trips and outdoor gatherings.", image_path: "logo .jpeg" },
    { slug: "corporate-events", title: "Corporate Events", description: "Professional sound and music for launches, team events, award nights, and company celebrations.", image_path: "WhatsApp Image 2026-12-11 at 4.10.43 PM.jpeg" },
    { slug: "special-occasions", title: "Special Occasions", description: "From birthdays to community celebrations, entertainment planned around your event and guests.", image_path: "mc.jpeg" },
    { slug: "graduation", title: "Graduation", description: "Celebrate this milestone with music, sound, and hosting that keeps family and friends celebrating.", image_path: "mc.jpeg" }
];

let siteSettings = { ...defaultSettings };
let supabaseClient = null;
try {
    supabaseClient = window.createSupabaseClient?.() || null;
} catch (error) {
    console.error("Could not initialize Supabase.", error);
}

function getImageUrl(path) {
    if (!path) return "";
    if (path.startsWith("storage:") && supabaseClient) {
        return supabaseClient.storage
            .from("site-media")
            .getPublicUrl(path.slice("storage:".length)).data.publicUrl;
    }
    if (/^https?:\/\//i.test(path)) return path;
    return encodeURI(path);
}

function makeEmptyMessage(text) {
    const message = document.createElement("p");
    message.className = "content-empty";
    message.textContent = text;
    return message;
}

function formatEventDate(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "Date to be announced";
    return new Intl.DateTimeFormat(undefined, {
        weekday: "short",
        day: "numeric",
        month: "long",
        year: "numeric"
    }).format(date);
}

function renderUpcomingEvents(events) {
    const grid = document.getElementById("upcomingEventsGrid");
    grid.replaceChildren();

    if (!events.length) {
        grid.appendChild(makeEmptyMessage("No upcoming events have been announced yet. Contact me to book your date."));
        return;
    }

    events.forEach((event) => {
        const card = document.createElement("article");
        card.className = "upcoming-card reveal";

        if (event.image_path) {
            const image = document.createElement("img");
            image.className = "upcoming-image";
            image.src = getImageUrl(event.image_path);
            image.alt = event.title;
            image.loading = "lazy";
            card.appendChild(image);
        }

        const details = document.createElement("div");
        details.className = "upcoming-details";
        const date = document.createElement("p");
        date.className = "event-date";
        date.textContent = formatEventDate(event.starts_at);
        const title = document.createElement("h3");
        title.textContent = event.title;
        const venue = document.createElement("p");
        venue.className = "event-venue";
        venue.textContent = event.venue || "Venue to be announced";
        details.append(date, title, venue);
        if (event.description) {
            const description = document.createElement("p");
            description.textContent = event.description;
            details.appendChild(description);
        }
        const link = document.createElement("a");
        link.className = "event-booking-link";
        link.href = "#contacts";
        link.textContent = "Enquire about this event ↗";
        details.appendChild(link);
        card.appendChild(details);
        grid.appendChild(card);
        if (revealObserver) revealObserver.observe(card);
    });
}

function renderEventTypes(eventTypes) {
    publicEventTypes = eventTypes;
    const grid = document.getElementById("eventTypesGrid");
    const serviceSelect = document.getElementById("contactService");
    grid.replaceChildren();
    serviceSelect.replaceChildren(new Option("Select an event type", "", true, true));

    if (!eventTypes.length) {
        grid.appendChild(makeEmptyMessage("Event information will be added soon."));
        return;
    }

    eventTypes.forEach((eventType, index) => {
        const card = document.createElement("article");
        card.className = "event-type-card reveal";
        const openLink = document.createElement("a");
        openLink.className = "event-type-open";
        openLink.href = `#gallery/${encodeURIComponent(eventType.slug)}`;
        openLink.setAttribute("aria-label", `See ${eventType.title} photos in the gallery`);
        const image = document.createElement("img");
        image.className = "event-type-image";
        image.src = getImageUrl(eventType.image_path);
        image.alt = eventType.title;
        image.loading = "lazy";
        const content = document.createElement("div");
        content.className = "event-type-content";
        const number = document.createElement("span");
        number.className = "event-type-index";
        number.textContent = String(index + 1).padStart(2, "0");
        const title = document.createElement("h3");
        title.textContent = eventType.title;
        const description = document.createElement("p");
        description.textContent = eventType.description;
        const linkText = document.createElement("span");
        linkText.className = "event-type-link";
        linkText.textContent = "See photos from this event ↗";
        content.append(number, title, description, linkText);
        openLink.append(image, content);
        card.appendChild(openLink);
        grid.appendChild(card);
        serviceSelect.add(new Option(eventType.title, eventType.title));
        if (revealObserver) revealObserver.observe(card);
    });
    serviceSelect.add(new Option("Other event", "Other event"));
}

function renderGalleryPage(slug) {
    const type = publicEventTypes.find((eventType) => eventType.slug === slug);
    const eyebrow = document.getElementById("galleryEyebrow");
    const title = document.getElementById("galleryTitle");
    const description = document.getElementById("galleryDescription");
    const backLink = document.getElementById("galleryCategoryBack");
    const isCategoryView = Boolean(slug);

    eyebrow.textContent = isCategoryView ? "Completed event photos" : "Out in the world";
    description.textContent = isCategoryView
        ? type?.description || ""
        : "A look back at the events, venues, and crowds that made every set memorable.";
    backLink.hidden = !isCategoryView;

    if (type) {
        title.textContent = type.title;
    } else if (isCategoryView) {
        title.textContent = "Event category";
    } else {
        const firstLine = document.createTextNode("Places, people");
        const lineBreak = document.createElement("br");
        const secondLine = document.createElement("span");
        secondLine.textContent = "and moments.";
        title.replaceChildren(firstLine, lineBreak, secondLine);
    }

    renderGallery(
        type
            ? publicGalleryItems.filter((item) => item.event_type_id === type.id)
            : isCategoryView ? [] : publicGalleryItems,
        "galleryGrid",
        "galleryEmpty",
        type
            ? `No completed ${type.title} events have been added yet.`
            : isCategoryView ? "This event category is unavailable." : "Gallery photos will be added soon."
    );
}

function renderGallery(items, gridId = "galleryGrid", emptyId = "galleryEmpty", emptyMessage = "Gallery photos will be added soon.") {
    const grid = document.getElementById(gridId);
    const empty = document.getElementById(emptyId);
    grid.replaceChildren();

    if (!items.length) {
        empty.textContent = emptyMessage;
        empty.hidden = false;
        return;
    }
    empty.hidden = true;

    items.forEach((item) => {
        const card = document.createElement("article");
        card.className = "gallery-card published-post reveal";
        const imageGrid = document.createElement("div");
        imageGrid.className = "gallery-image published-image has-photo";
        const photos = Array.isArray(item.image_paths) ? item.image_paths : [];
        if (photos.length === 1) imageGrid.classList.add("single-photo");
        if (photos.length === 3) imageGrid.classList.add("three-photos");
        if (photos.length > 4) imageGrid.classList.add("many-photos");

        photos.forEach((path) => {
            const image = document.createElement("img");
            image.className = "published-photo";
            image.src = getImageUrl(path);
            image.alt = item.title;
            image.loading = "lazy";
            imageGrid.appendChild(image);
        });

        const label = document.createElement("span");
        label.textContent = "DJ BORICH • LIVE";
        imageGrid.appendChild(label);

        const caption = document.createElement("div");
        caption.className = "gallery-caption";
        const details = document.createElement("div");
        const title = document.createElement("h3");
        title.textContent = item.title;
        details.appendChild(title);
        const meta = [item.location, item.event_date ? formatEventDate(item.event_date) : ""]
            .filter(Boolean)
            .join(" • ");
        if (meta) {
            const location = document.createElement("span");
            location.className = "published-description";
            location.textContent = meta;
            details.appendChild(location);
        }
        if (item.description) {
            const description = document.createElement("span");
            description.className = "published-description";
            description.textContent = item.description;
            details.appendChild(description);
        }
        const enquiry = document.createElement("a");
        enquiry.href = "#contacts";
        enquiry.className = "gallery-enquiry";
        enquiry.setAttribute("aria-label", `Enquire about ${item.title}`);
        enquiry.textContent = "↗";
        caption.append(details, enquiry);
        card.append(imageGrid, caption);
        grid.appendChild(card);
        if (revealObserver) revealObserver.observe(card);
    });
}

function renderSocialLinks(links) {
    const svgNamespace = "http://www.w3.org/2000/svg";
    function createSocialIcon(name) {
        const icon = document.createElementNS(svgNamespace, "svg");
        icon.setAttribute("class", "social-icon");
        icon.setAttribute("viewBox", "0 0 24 24");
        icon.setAttribute("aria-hidden", "true");
        icon.setAttribute("focusable", "false");

        const addShape = (tag, attributes) => {
            const shape = document.createElementNS(svgNamespace, tag);
            Object.entries(attributes).forEach(([attribute, value]) => {
                shape.setAttribute(attribute, value);
            });
            icon.appendChild(shape);
        };

        const key = name.toLowerCase().replace(/[^a-z]/g, "");
        if (key === "youtube") {
            addShape("rect", { x: "2.5", y: "5", width: "19", height: "14", rx: "4", fill: "none", stroke: "currentColor", "stroke-width": "2" });
            addShape("path", { d: "m10 9 5 3-5 3z", fill: "currentColor" });
        } else if (key === "facebook") {
            addShape("path", { d: "M13.5 21v-8h2.7l.4-3h-3.1V8.1c0-.9.3-1.5 1.6-1.5h1.7V3.9c-.3 0-1.4-.1-2.6-.1-2.6 0-4.3 1.6-4.3 4.5V10H7v3h2.9v8z", fill: "currentColor" });
        } else if (key === "instagram") {
            addShape("rect", { x: "3", y: "3", width: "18", height: "18", rx: "5", fill: "none", stroke: "currentColor", "stroke-width": "2" });
            addShape("circle", { cx: "12", cy: "12", r: "4", fill: "none", stroke: "currentColor", "stroke-width": "2" });
            addShape("circle", { cx: "17.5", cy: "6.5", r: "1.2", fill: "currentColor" });
        } else if (key === "tiktok") {
            addShape("path", { d: "M15 3h-3v11.2a3.2 3.2 0 1 1-2.4-3.1v2.6a.8.8 0 1 0 .5.8V3h2.5c.2 1.8 1.4 3 3.4 3.4v2.5c-1.3-.1-2.5-.6-3.4-1.4v4.7a5.7 5.7 0 1 1-5.7-5.7c.5 0 1 .1 1.5.2v2.6a3 3 0 1 0 1.6 2.7V3z", fill: "currentColor" });
        } else if (key === "hearthis") {
            [[3, 9], [7, 15], [11, 20], [15, 14], [19, 8]].forEach(([x, height]) => {
                addShape("rect", { x: String(x), y: String((24 - height) / 2), width: "2", height: String(height), rx: "1", fill: "currentColor" });
            });
        } else {
            addShape("path", { d: "M14 4h6v6m0-6-9 9M18 13v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h5", fill: "none", stroke: "currentColor", "stroke-width": "2", "stroke-linecap": "round", "stroke-linejoin": "round" });
        }

        return icon;
    }

    const containers = [
        document.getElementById("socialLinks"),
        document.getElementById("footerLinks")
    ];
    containers.forEach((container) => {
        container.replaceChildren();
        Object.entries(links || {}).forEach(([name, value]) => {
            if (!value) return;
            let url;
            try {
                url = new URL(value);
            } catch {
                return;
            }
            if (url.protocol !== "https:" && url.protocol !== "http:") return;
            const link = document.createElement("a");
            link.href = url.href;
            link.target = "_blank";
            link.rel = "noopener noreferrer";
            const label = document.createElement("span");
            label.textContent = name;
            link.append(createSocialIcon(name), label);
            container.appendChild(link);
        });
    });
}

function renderSettings(settings) {
    siteSettings = { ...defaultSettings, ...settings };
    document.getElementById("heroKicker").textContent = siteSettings.hero_kicker;
    document.getElementById("heroTitle").textContent = siteSettings.hero_title;
    document.getElementById("heroDescription").textContent = siteSettings.hero_description;
    const heroImagePath = siteSettings.hero_image_path === "255c3c79-04ab-43fc-81c4-85c4ac721187.png"
        ? defaultSettings.hero_image_path
        : siteSettings.hero_image_path;
    document.getElementById("heroImage").src = getImageUrl(heroImagePath);

    const digits = (siteSettings.whatsapp_number || "").replace(/\D/g, "");
    const whatsappUrl = `https://wa.me/${digits}`;
    document.getElementById("whatsappLink").href = whatsappUrl;
    document.getElementById("whatsappDisplay").textContent = digits
        ? `+${digits}`
        : "Contact me on WhatsApp";
    document.getElementById("whatsappFloat").href =
        `${whatsappUrl}?text=${encodeURIComponent("Hello DJ BORICH, I'd like to make an enquiry.")}`;

    const emailNote = document.getElementById("contactEmailNote");
    emailNote.replaceChildren();
    if (siteSettings.contact_email) {
        const email = document.createElement("a");
        email.href = `mailto:${siteSettings.contact_email}`;
        email.textContent = siteSettings.contact_email;
        emailNote.append("Email: ", email);
    }
    renderSocialLinks(siteSettings.social_links || {});
}

function showContentError(message) {
    document.getElementById("upcomingEventsGrid").replaceChildren(makeEmptyMessage(message));
    document.getElementById("eventTypesGrid").replaceChildren(makeEmptyMessage(message));
    document.getElementById("galleryGrid").replaceChildren();
    const galleryEmpty = document.getElementById("galleryEmpty");
    galleryEmpty.textContent = message;
    galleryEmpty.hidden = false;
}

async function loadPublicContent() {
    if (!supabaseClient) {
        renderSettings(defaultSettings);
        renderEventTypes(defaultEventTypes);
        renderUpcomingEvents([]);
        publicGalleryItems = [];
        renderGallery([]);
        if (getViewFromHash(window.location.hash) === "gallery") {
            renderGalleryPage(getGalleryCategorySlug(window.location.hash));
        }
        return;
    }

    const [settingsResult, eventsResult, typesResult, galleryResult] = await Promise.all([
        supabaseClient.from("site_settings").select("*").eq("id", 1).single(),
        supabaseClient.from("upcoming_events").select("*").order("starts_at", { ascending: true }),
        supabaseClient.from("event_types").select("*").eq("is_visible", true).order("sort_order"),
        supabaseClient.from("gallery_items").select("*").order("created_at", { ascending: false })
    ]);

    const failedResult = [settingsResult, eventsResult, typesResult, galleryResult]
        .find((result) => result.error);
    if (failedResult) {
        throw new Error(failedResult.error.message);
    }

    renderSettings(settingsResult.data);
    renderUpcomingEvents(eventsResult.data || []);
    renderEventTypes(typesResult.data || []);
    publicGalleryItems = galleryResult.data || [];
    renderGallery(publicGalleryItems);
    if (getViewFromHash(window.location.hash) === "gallery") {
        renderGalleryPage(getGalleryCategorySlug(window.location.hash));
    }
}

loadPublicContent().catch((error) => {
    console.error("Could not load website content.", error);
    showContentError("Event details are temporarily unavailable. Please contact DJ BORICH directly.");
    renderSettings(defaultSettings);
});

const contactForm = document.getElementById("contactForm");
const formNote = document.getElementById("formNote");

contactForm?.addEventListener("submit", (event) => {
    event.preventDefault();
    const digits = (siteSettings.whatsapp_number || "").replace(/\D/g, "");
    if (!digits) {
        formNote.textContent = "WhatsApp contact is not configured yet.";
        return;
    }

    const data = new FormData(contactForm);
    const text = encodeURIComponent(
        `Hello DJ BORICH, I'd like to make an enquiry.\n\nName: ${data.get("name")}\nEmail: ${data.get("email")}\nEvent: ${data.get("service")}\n\n${data.get("message")}`
    );
    formNote.textContent = "Opening WhatsApp...";
    window.open(`https://wa.me/${digits}?text=${text}`, "_blank", "noopener");
});

document.getElementById("year").textContent = new Date().getFullYear();
