const supabaseClient = window.createSupabaseClient?.() || null;
const setupWarning = document.getElementById("setupWarning");
const loginPanel = document.getElementById("loginPanel");
const dashboard = document.getElementById("dashboard");
const loginStatus = document.getElementById("loginStatus");
const dashboardStatus = document.getElementById("dashboardStatus");

let currentUserId = null;
let heroExistingImage = "";
let upcomingExistingImage = "";
let eventTypeExistingImage = "";
let eventTypeExistingSortOrder = 0;
let galleryExistingImages = [];
const eventTypeNames = new Map();

function showStatus(element, message, isError = false) {
    element.textContent = message;
    element.classList.toggle("error", isError);
}

function requireSupabase() {
    if (!supabaseClient) {
        throw new Error("Supabase is not configured. Follow SUPABASE_SETUP.md first.");
    }
}

function imageUrl(path) {
    if (!path) return "";
    if (path.startsWith("storage:")) {
        return supabaseClient.storage
            .from("site-media")
            .getPublicUrl(path.slice("storage:".length)).data.publicUrl;
    }
    if (/^https?:\/\//i.test(path)) return path;
    return encodeURI(path);
}

function showImagePreview(container, paths = [], files = []) {
    container.replaceChildren();
    paths.forEach((path) => {
        const image = document.createElement("img");
        image.src = imageUrl(path);
        image.alt = "Current photo";
        container.appendChild(image);
    });
    files.forEach((file) => {
        const image = document.createElement("img");
        image.src = URL.createObjectURL(file);
        image.alt = "Selected photo";
        container.appendChild(image);
    });
    container.classList.toggle("hidden", !paths.length && !files.length);
}

function makeRecordRow(title, meta, photoPath, actions) {
    const row = document.createElement("article");
    row.className = "record-row";
    if (photoPath) {
        const image = document.createElement("img");
        image.className = "record-thumb";
        image.src = imageUrl(photoPath);
        image.alt = "";
        image.loading = "lazy";
        row.appendChild(image);
    } else {
        const placeholder = document.createElement("div");
        placeholder.className = "record-placeholder";
        row.appendChild(placeholder);
    }

    const copy = document.createElement("div");
    copy.className = "record-copy";
    const heading = document.createElement("strong");
    heading.textContent = title;
    const subheading = document.createElement("span");
    subheading.textContent = meta || "";
    copy.append(heading, subheading);
    row.appendChild(copy);

    const actionGroup = document.createElement("div");
    actionGroup.className = "record-actions";
    actions.forEach(({ label, danger, onClick }) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = danger ? "btn btn-danger" : "btn";
        button.textContent = label;
        button.addEventListener("click", onClick);
        actionGroup.appendChild(button);
    });
    row.appendChild(actionGroup);
    return row;
}

function showListEmpty(container, text) {
    const message = document.createElement("p");
    message.className = "helper";
    message.textContent = text;
    container.appendChild(message);
}

function formatDate(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    return new Intl.DateTimeFormat(undefined, {
        dateStyle: "medium",
        timeStyle: "short"
    }).format(date);
}

function toLocalDateTime(value) {
    if (!value) return "";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
    return date.toISOString().slice(0, 16);
}

function slugify(value) {
    return value.normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
}

function fileExtension(file) {
    const extensions = {
        "image/jpeg": "jpg",
        "image/png": "png",
        "image/webp": "webp"
    };
    const extension = extensions[file.type];
    if (!extension) {
        throw new Error("Use a JPG, PNG, or WebP image.");
    }
    if (file.size > 8 * 1024 * 1024) {
        throw new Error(`${file.name} is larger than 8 MB.`);
    }
    return extension;
}

function makeStoragePath(file, folder) {
    const extension = fileExtension(file);
    const uniqueId = window.crypto?.randomUUID
        ? window.crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
    return `${currentUserId}/${folder}/${uniqueId}.${extension}`;
}

async function uploadFiles(files, folder) {
    requireSupabase();
    if (files.length > 12) {
        throw new Error("Select no more than 12 photos at a time.");
    }

    const uploadedPaths = [];
    try {
        for (const file of files) {
            const path = makeStoragePath(file, folder);
            const { error } = await supabaseClient.storage
                .from("site-media")
                .upload(path, file, {
                    cacheControl: "3600",
                    contentType: file.type,
                    upsert: false
                });
            if (error) throw error;
            uploadedPaths.push(`storage:${path}`);
        }
        return uploadedPaths;
    } catch (error) {
        const storagePaths = uploadedPaths
            .filter((path) => path.startsWith("storage:"))
            .map((path) => path.slice("storage:".length));
        if (storagePaths.length) {
            const { error: cleanupError } = await supabaseClient.storage
                .from("site-media")
                .remove(storagePaths);
            if (cleanupError) {
                console.error("Could not clean up partially uploaded images.", cleanupError);
            }
        }
        throw error;
    }
}

async function removeStoredImages(paths) {
    const storagePaths = paths
        .filter((path) => path?.startsWith("storage:"))
        .map((path) => path.slice("storage:".length));
    if (!storagePaths.length) return;
    const { error } = await supabaseClient.storage
        .from("site-media")
        .remove(storagePaths);
    if (error) throw error;
}

async function requireAdmin(session) {
    const { data, error } = await supabaseClient
        .from("site_admins")
        .select("user_id")
        .eq("user_id", session.user.id)
        .maybeSingle();
    if (error) throw error;
    if (!data) {
        await supabaseClient.auth.signOut();
        throw new Error("This account is not authorized to edit the website.");
    }
    currentUserId = session.user.id;
    loginPanel.classList.add("hidden");
    dashboard.classList.remove("hidden");
    showStatus(dashboardStatus, "");
    await loadDashboard();
}

function renderSettings(settings) {
    document.getElementById("heroKickerInput").value = settings.hero_kicker || "";
    document.getElementById("heroTitleInput").value = settings.hero_title || "";
    document.getElementById("heroDescriptionInput").value = settings.hero_description || "";
    heroExistingImage = settings.hero_image_path || "";
    showImagePreview(
        document.getElementById("heroImagePreview"),
        heroExistingImage ? [heroExistingImage] : []
    );
    document.getElementById("whatsappInput").value = settings.whatsapp_number || "";
    document.getElementById("emailInput").value = settings.contact_email || "";

    const socialLinks = settings.social_links || {};
    document.getElementById("hearThisInput").value = socialLinks.HearThis || "";
    document.getElementById("youtubeInput").value = socialLinks.YouTube || "";
    document.getElementById("tiktokInput").value = socialLinks.TikTok || "";
    document.getElementById("facebookInput").value = socialLinks.Facebook || "";
    document.getElementById("instagramInput").value = socialLinks.Instagram || "";

    const knownNames = new Set(["HearThis", "YouTube", "TikTok", "Facebook", "Instagram"]);
    const customLinks = Object.entries(socialLinks)
        .filter(([name]) => !knownNames.has(name));
    const customList = document.getElementById("customSocialList");
    customList.replaceChildren();
    customLinks.forEach(([name, url]) => addCustomSocialRow(name, url));
    if (!customLinks.length) addCustomSocialRow();
}

function addCustomSocialRow(name = "", url = "") {
    const row = document.createElement("div");
    row.className = "custom-social-row";
    const nameLabel = document.createElement("label");
    nameLabel.textContent = "Platform name";
    const nameInput = document.createElement("input");
    nameInput.type = "text";
    nameInput.maxLength = 40;
    nameInput.placeholder = "SoundCloud";
    nameInput.value = name;
    nameLabel.appendChild(nameInput);

    const urlLabel = document.createElement("label");
    urlLabel.textContent = "Profile URL";
    const urlInput = document.createElement("input");
    urlInput.type = "url";
    urlInput.placeholder = "https://";
    urlInput.value = url;
    urlLabel.appendChild(urlInput);

    const removeButton = document.createElement("button");
    removeButton.type = "button";
    removeButton.className = "btn btn-danger";
    removeButton.textContent = "Remove";
    removeButton.addEventListener("click", () => row.remove());

    row.append(nameLabel, urlLabel, removeButton);
    document.getElementById("customSocialList").appendChild(row);
}

function renderUpcomingList(events) {
    const container = document.getElementById("upcomingList");
    container.replaceChildren();
    if (!events.length) {
        showListEmpty(container, "No upcoming events have been added.");
        return;
    }

    events.forEach((event) => {
        const meta = [formatDate(event.starts_at), event.venue, event.is_published ? "Published" : "Hidden"]
            .filter(Boolean)
            .join(" • ");
        const row = makeRecordRow(event.title, meta, event.image_path, [
            { label: "Edit", onClick: () => editUpcomingEvent(event) },
            { label: "Delete", danger: true, onClick: () => deleteUpcomingEvent(event) }
        ]);
        container.appendChild(row);
    });
}

function renderEventTypes(types) {
    const container = document.getElementById("eventTypeList");
    const categorySelect = document.getElementById("galleryEventType");
    const selectedCategory = categorySelect.value;
    container.replaceChildren();
    categorySelect.replaceChildren(new Option("Select an event type", ""));
    eventTypeNames.clear();
    types.forEach((type) => {
        eventTypeNames.set(type.id, type.title);
        categorySelect.add(new Option(type.title, type.id));
    });
    categorySelect.value = selectedCategory;

    if (!types.length) {
        showListEmpty(container, "No event types have been added.");
        return;
    }

    types.forEach((type) => {
        const meta = `${type.is_visible ? "Visible on site" : "Hidden"}${type.description ? ` • ${type.description}` : ""}`;
        const row = makeRecordRow(type.title, meta, type.image_path, [
            { label: "Edit", onClick: () => editEventType(type) },
            { label: "Delete", danger: true, onClick: () => deleteEventType(type) }
        ]);
        container.appendChild(row);
    });
}

function renderGalleryItems(items) {
    const container = document.getElementById("galleryList");
    container.replaceChildren();
    if (!items.length) {
        showListEmpty(container, "No gallery items have been added.");
        return;
    }

    items.forEach((item) => {
        const meta = [eventTypeNames.get(item.event_type_id), item.location, item.event_date, `${item.image_paths.length} photo(s)`]
            .filter(Boolean)
            .join(" • ");
        const row = makeRecordRow(item.title, meta, item.image_paths[0], [
            { label: "Edit", onClick: () => editGalleryItem(item) },
            { label: "Delete", danger: true, onClick: () => deleteGalleryItem(item) }
        ]);
        container.appendChild(row);
    });
}

async function loadDashboard() {
    requireSupabase();
    const [settingsResult, upcomingResult, typesResult, galleryResult] = await Promise.all([
        supabaseClient.from("site_settings").select("*").eq("id", 1).single(),
        supabaseClient.from("upcoming_events").select("*").order("starts_at", { ascending: true }),
        supabaseClient.from("event_types").select("*").order("sort_order", { ascending: true }),
        supabaseClient.from("gallery_items").select("*").order("created_at", { ascending: false })
    ]);

    for (const result of [settingsResult, upcomingResult, typesResult, galleryResult]) {
        if (result.error) throw result.error;
    }

    renderSettings(settingsResult.data);
    renderUpcomingList(upcomingResult.data || []);
    renderEventTypes(typesResult.data || []);
    renderGalleryItems(galleryResult.data || []);
}

async function updateSettings(values) {
    const { error } = await supabaseClient
        .from("site_settings")
        .update(values)
        .eq("id", 1)
        .select("id")
        .single();
    if (error) throw error;
}

async function saveRow(table, id, values) {
    if (!id) {
        const { error } = await supabaseClient.from(table).insert(values);
        if (error) throw error;
        return;
    }

    const { data, error } = await supabaseClient
        .from(table)
        .update(values)
        .eq("id", id)
        .select("id")
        .maybeSingle();
    if (error) throw error;
    if (!data) throw new Error("No matching record was updated.");
}

async function deleteRow(table, id) {
    const { error } = await supabaseClient
        .from(table)
        .delete()
        .eq("id", id)
        .select("id")
        .single();
    if (error) throw error;
}

function populateEditForm(form, resetStatusId) {
    document.getElementById(resetStatusId).textContent = "";
    form.scrollIntoView({ behavior: "smooth", block: "center" });
}

function editUpcomingEvent(event) {
    document.getElementById("upcomingId").value = event.id;
    document.getElementById("upcomingTitle").value = event.title;
    document.getElementById("upcomingStartsAt").value = toLocalDateTime(event.starts_at);
    document.getElementById("upcomingVenue").value = event.venue || "";
    document.getElementById("upcomingDescription").value = event.description || "";
    document.getElementById("upcomingPublished").checked = event.is_published;
    document.getElementById("upcomingSubmit").textContent = "Save event changes";
    upcomingExistingImage = event.image_path || "";
    showImagePreview(document.getElementById("upcomingPreview"), upcomingExistingImage ? [upcomingExistingImage] : []);
    populateEditForm(document.getElementById("upcomingForm"), "upcomingStatus");
}

function editEventType(type) {
    document.getElementById("eventTypeId").value = type.id;
    document.getElementById("eventTypeTitle").value = type.title;
    document.getElementById("eventTypeDescription").value = type.description || "";
    document.getElementById("eventTypeVisible").checked = type.is_visible;
    document.getElementById("eventTypeSubmit").textContent = "Save event type";
    eventTypeExistingImage = type.image_path || "";
    eventTypeExistingSortOrder = type.sort_order || 0;
    showImagePreview(document.getElementById("eventTypePreview"), eventTypeExistingImage ? [eventTypeExistingImage] : []);
    populateEditForm(document.getElementById("eventTypeForm"), "eventTypeStatus");
}

function editGalleryItem(item) {
    document.getElementById("galleryId").value = item.id;
    document.getElementById("galleryEventType").value = item.event_type_id || "";
    document.getElementById("galleryTitle").value = item.title;
    document.getElementById("galleryLocation").value = item.location || "";
    document.getElementById("galleryDescription").value = item.description || "";
    document.getElementById("gallerySubmit").textContent = "Save gallery changes";
    galleryExistingImages = item.image_paths || [];
    document.getElementById("galleryImageHelp").textContent =
        `${galleryExistingImages.length} current photo(s). New photos are added to this set; delete the gallery item to replace its photos.`;
    showImagePreview(document.getElementById("galleryPreview"), galleryExistingImages);
    populateEditForm(document.getElementById("galleryForm"), "galleryStatus");
}

async function deleteUpcomingEvent(event) {
    if (!window.confirm(`Delete "${event.title}"?`)) return;
    let deleted = false;
    try {
        await deleteRow("upcoming_events", event.id);
        deleted = true;
        await loadDashboard();
        try {
            await removeStoredImages([event.image_path]);
        } catch (cleanupError) {
            showStatus(document.getElementById("upcomingStatus"), `Event deleted, but its image could not be removed: ${cleanupError.message}`, true);
        }
    } catch (error) {
        const message = deleted
            ? `Event deleted, but the list could not be refreshed: ${error.message}`
            : `Could not delete event: ${error.message}`;
        showStatus(document.getElementById("upcomingStatus"), message, true);
    }
}

async function deleteEventType(type) {
    if (!window.confirm(`Delete "${type.title}" from the event types?`)) return;
    let deleted = false;
    try {
        await deleteRow("event_types", type.id);
        deleted = true;
        await loadDashboard();
        try {
            await removeStoredImages([type.image_path]);
        } catch (cleanupError) {
            showStatus(document.getElementById("eventTypeStatus"), `Event type deleted, but its image could not be removed: ${cleanupError.message}`, true);
        }
    } catch (error) {
        const message = deleted
            ? `Event type deleted, but the list could not be refreshed: ${error.message}`
            : `Could not delete event type: ${error.message}`;
        showStatus(document.getElementById("eventTypeStatus"), message, true);
    }
}

async function deleteGalleryItem(item) {
    if (!window.confirm(`Delete "${item.title}" and its gallery entry?`)) return;
    let deleted = false;
    try {
        await deleteRow("gallery_items", item.id);
        deleted = true;
        await loadDashboard();
        try {
            await removeStoredImages(item.image_paths || []);
        } catch (cleanupError) {
            showStatus(document.getElementById("galleryStatus"), `Gallery item deleted, but its photos could not be removed: ${cleanupError.message}`, true);
        }
    } catch (error) {
        const message = deleted
            ? `Gallery item deleted, but the list could not be refreshed: ${error.message}`
            : `Could not delete gallery entry: ${error.message}`;
        showStatus(document.getElementById("galleryStatus"), message, true);
    }
}

async function nextEventTypeSortOrder() {
    const { data, error } = await supabaseClient
        .from("event_types")
        .select("sort_order")
        .order("sort_order", { ascending: false })
        .limit(1)
        .maybeSingle();
    if (error) throw error;
    return (data?.sort_order || 0) + 1;
}

function resetFormState(form, callback) {
    form.addEventListener("reset", () => {
        window.setTimeout(() => {
            callback();
        }, 0);
    });
}

document.querySelectorAll(".admin-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
        document.querySelectorAll(".admin-tab").forEach((item) => {
            item.setAttribute("aria-selected", String(item === tab));
        });
        document.querySelectorAll(".admin-panel").forEach((panel) => {
            panel.classList.toggle("active", panel.id === tab.dataset.panelTarget);
        });
    });
});

document.getElementById("homeForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const status = document.getElementById("homeStatus");
    let uploadedPaths = [];
    let settingsSaved = false;
    let cleanupWarning = "";
    showStatus(status, "Saving...");
    try {
        const files = Array.from(document.getElementById("heroImageInput").files || []);
        if (files.length) uploadedPaths = await uploadFiles(files, "home");
        await updateSettings({
            hero_kicker: document.getElementById("heroKickerInput").value.trim(),
            hero_title: document.getElementById("heroTitleInput").value.trim(),
            hero_description: document.getElementById("heroDescriptionInput").value.trim(),
            hero_image_path: uploadedPaths[0] || heroExistingImage,
            updated_at: new Date().toISOString()
        });
        settingsSaved = true;
        if (uploadedPaths.length && heroExistingImage) {
            try {
                await removeStoredImages([heroExistingImage]);
            } catch (cleanupError) {
                console.error("Could not remove the replaced home image.", cleanupError);
                cleanupWarning = ` The previous image could not be removed: ${cleanupError.message}`;
            }
        }
        heroExistingImage = uploadedPaths[0] || heroExistingImage;
        document.getElementById("homeForm").reset();
        await loadDashboard();
        showStatus(
            status,
            `Saved online. Visitors will see the updated Home page.${cleanupWarning}`,
            Boolean(cleanupWarning)
        );
    } catch (error) {
        if (uploadedPaths.length && !settingsSaved) {
            try {
                await removeStoredImages(uploadedPaths);
            } catch (cleanupError) {
                console.error("Could not clean up uploaded home image.", cleanupError);
            }
        }
        const message = settingsSaved
            ? `Home page saved, but content could not be refreshed: ${error.message}`
            : `Could not save Home page: ${error.message}`;
        showStatus(status, message, true);
    }
});
document.getElementById("heroImageInput").addEventListener("change", (event) => {
    showImagePreview(
        document.getElementById("heroImagePreview"),
        heroExistingImage ? [heroExistingImage] : [],
        Array.from(event.target.files || [])
    );
});

const upcomingForm = document.getElementById("upcomingForm");
upcomingForm.addEventListener("change", (event) => {
    if (event.target.id === "upcomingImage") {
        showImagePreview(
            document.getElementById("upcomingPreview"),
            upcomingExistingImage ? [upcomingExistingImage] : [],
            Array.from(event.target.files || [])
        );
    }
});
upcomingForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const status = document.getElementById("upcomingStatus");
    const id = document.getElementById("upcomingId").value;
    let uploadedPaths = [];
    let recordSaved = false;
    let cleanupWarning = "";
    showStatus(status, "Saving event...");
    try {
        const files = Array.from(document.getElementById("upcomingImage").files || []);
        if (files.length) uploadedPaths = await uploadFiles(files, "events");
        const imagePath = uploadedPaths[0] || upcomingExistingImage;
        await saveRow("upcoming_events", id, {
            title: document.getElementById("upcomingTitle").value.trim(),
            starts_at: new Date(document.getElementById("upcomingStartsAt").value).toISOString(),
            venue: document.getElementById("upcomingVenue").value.trim(),
            description: document.getElementById("upcomingDescription").value.trim(),
            image_path: imagePath,
            is_published: document.getElementById("upcomingPublished").checked
        });
        recordSaved = true;
        if (uploadedPaths.length && upcomingExistingImage) {
            try {
                await removeStoredImages([upcomingExistingImage]);
            } catch (cleanupError) {
                console.error("Could not remove the replaced event image.", cleanupError);
                cleanupWarning = ` The previous image could not be removed: ${cleanupError.message}`;
            }
        }
        upcomingForm.reset();
        upcomingExistingImage = "";
        await loadDashboard();
        showStatus(status, `Event saved online.${cleanupWarning}`, Boolean(cleanupWarning));
    } catch (error) {
        if (uploadedPaths.length && !recordSaved) {
            try {
                await removeStoredImages(uploadedPaths);
            } catch (cleanupError) {
                console.error("Could not clean up uploaded event image.", cleanupError);
            }
        }
        const message = recordSaved
            ? `Event saved, but the list could not be refreshed: ${error.message}`
            : `Could not save event: ${error.message}`;
        showStatus(status, message, true);
    }
});
resetFormState(upcomingForm, () => {
    upcomingExistingImage = "";
    document.getElementById("upcomingSubmit").textContent = "Add upcoming event";
    showImagePreview(document.getElementById("upcomingPreview"));
    showStatus(document.getElementById("upcomingStatus"), "");
});

const eventTypeForm = document.getElementById("eventTypeForm");
eventTypeForm.addEventListener("change", (event) => {
    if (event.target.id === "eventTypeImage") {
        showImagePreview(
            document.getElementById("eventTypePreview"),
            eventTypeExistingImage ? [eventTypeExistingImage] : [],
            Array.from(event.target.files || [])
        );
    }
});
eventTypeForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const status = document.getElementById("eventTypeStatus");
    const id = document.getElementById("eventTypeId").value;
    let uploadedPaths = [];
    let recordSaved = false;
    let cleanupWarning = "";
    showStatus(status, "Saving event type...");
    try {
        const files = Array.from(document.getElementById("eventTypeImage").files || []);
        if (files.length) uploadedPaths = await uploadFiles(files, "event-types");
        const title = document.getElementById("eventTypeTitle").value.trim();
        const imagePath = uploadedPaths[0] || eventTypeExistingImage;
        const slug = slugify(title);
        if (!imagePath) throw new Error("Choose an event photo.");
        if (!slug) throw new Error("Enter a name containing letters or numbers.");
        const sortOrder = id ? eventTypeExistingSortOrder : await nextEventTypeSortOrder();
        await saveRow("event_types", id, {
            slug,
            title,
            description: document.getElementById("eventTypeDescription").value.trim(),
            image_path: imagePath,
            is_visible: document.getElementById("eventTypeVisible").checked,
            sort_order: sortOrder
        });
        recordSaved = true;
        if (uploadedPaths.length && eventTypeExistingImage) {
            try {
                await removeStoredImages([eventTypeExistingImage]);
            } catch (cleanupError) {
                console.error("Could not remove the replaced event type image.", cleanupError);
                cleanupWarning = ` The previous image could not be removed: ${cleanupError.message}`;
            }
        }
        eventTypeForm.reset();
        eventTypeExistingImage = "";
        await loadDashboard();
        showStatus(status, `Event type saved online.${cleanupWarning}`, Boolean(cleanupWarning));
    } catch (error) {
        if (uploadedPaths.length && !recordSaved) {
            try {
                await removeStoredImages(uploadedPaths);
            } catch (cleanupError) {
                console.error("Could not clean up uploaded event type image.", cleanupError);
            }
        }
        const message = recordSaved
            ? `Event type saved, but the list could not be refreshed: ${error.message}`
            : `Could not save event type: ${error.message}`;
        showStatus(status, message, true);
    }
});
resetFormState(eventTypeForm, () => {
    eventTypeExistingImage = "";
    eventTypeExistingSortOrder = 0;
    document.getElementById("eventTypeSubmit").textContent = "Add event type";
    showImagePreview(document.getElementById("eventTypePreview"));
    showStatus(document.getElementById("eventTypeStatus"), "");
});

const galleryForm = document.getElementById("galleryForm");
galleryForm.addEventListener("change", (event) => {
    if (event.target.id === "galleryImages") {
        showImagePreview(
            document.getElementById("galleryPreview"),
            galleryExistingImages,
            Array.from(event.target.files || [])
        );
    }
});
galleryForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const status = document.getElementById("galleryStatus");
    const id = document.getElementById("galleryId").value;
    let uploadedPaths = [];
    let recordSaved = false;
    showStatus(status, "Saving gallery item...");
    try {
        const files = Array.from(document.getElementById("galleryImages").files || []);
        if (galleryExistingImages.length + files.length > 12) {
            throw new Error("A gallery item can contain no more than 12 photos.");
        }
        if (!galleryExistingImages.length && !files.length) {
            throw new Error("Choose at least one photo.");
        }
        if (files.length) uploadedPaths = await uploadFiles(files, "gallery");
        await saveRow("gallery_items", id, {
            event_type_id: document.getElementById("galleryEventType").value,
            title: document.getElementById("galleryTitle").value.trim(),
            location: document.getElementById("galleryLocation").value.trim(),
            description: document.getElementById("galleryDescription").value.trim(),
            image_paths: [...galleryExistingImages, ...uploadedPaths]
        });
        recordSaved = true;
        galleryForm.reset();
        galleryExistingImages = [];
        document.getElementById("galleryImageHelp").textContent =
            "Select multiple photos at once (up to 12 per post). Edit a post to add more photos, or create another post for the same event type.";
        await loadDashboard();
        showStatus(status, "Gallery item saved online.");
    } catch (error) {
        if (uploadedPaths.length && !recordSaved) {
            try {
                await removeStoredImages(uploadedPaths);
            } catch (cleanupError) {
                console.error("Could not clean up uploaded gallery images.", cleanupError);
            }
        }
        const message = recordSaved
            ? `Gallery item saved, but the list could not be refreshed: ${error.message}`
            : `Could not save gallery item: ${error.message}`;
        showStatus(status, message, true);
    }
});
resetFormState(galleryForm, () => {
    galleryExistingImages = [];
    document.getElementById("gallerySubmit").textContent = "Add to gallery";
    document.getElementById("galleryImageHelp").textContent =
        "Select multiple photos at once (up to 12 per post). Edit a post to add more photos, or create another post for the same event type.";
    showImagePreview(document.getElementById("galleryPreview"));
    showStatus(document.getElementById("galleryStatus"), "");
});

document.getElementById("contactsForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const status = document.getElementById("contactsStatus");
    const whatsappNumber = document.getElementById("whatsappInput").value.replace(/\D/g, "");
    if (whatsappNumber.length < 7 || whatsappNumber.length > 15) {
        showStatus(status, "Enter a WhatsApp number with country code (7–15 digits).", true);
        return;
    }

    const socialLinks = {
        HearThis: document.getElementById("hearThisInput").value.trim(),
        YouTube: document.getElementById("youtubeInput").value.trim(),
        TikTok: document.getElementById("tiktokInput").value.trim(),
        Facebook: document.getElementById("facebookInput").value.trim(),
        Instagram: document.getElementById("instagramInput").value.trim()
    };
    for (const [name, value] of Object.entries(socialLinks)) {
        if (!value) continue;
        try {
            const url = new URL(value);
            if (url.protocol !== "https:" && url.protocol !== "http:") {
                throw new Error("Use an http or https profile link.");
            }
        } catch (error) {
            showStatus(status, `Check the ${name} URL: ${error.message}`, true);
            return;
        }
    }
    const customLinks = document.querySelectorAll(".custom-social-row");
    for (const row of customLinks) {
        const [nameInput, urlInput] = row.querySelectorAll("input");
        const name = nameInput.value.trim();
        const url = urlInput.value.trim();
        if (Boolean(name) !== Boolean(url)) {
            showStatus(status, "Fill in both the platform name and profile URL for each extra handle.", true);
            return;
        }
        if (!name) continue;
        if (Object.keys(socialLinks).some((existingName) => existingName.toLowerCase() === name.toLowerCase())) {
            showStatus(status, `The online handle "${name}" is listed more than once.`, true);
            return;
        }
        try {
            const parsedUrl = new URL(url);
            if (parsedUrl.protocol !== "https:" && parsedUrl.protocol !== "http:") {
                throw new Error("Use an http or https profile link.");
            }
        } catch (error) {
            showStatus(status, `Check the ${name} URL: ${error.message}`, true);
            return;
        }
        socialLinks[name] = url;
    }

    showStatus(status, "Saving contact details...");
    try {
        await updateSettings({
            whatsapp_number: whatsappNumber,
            contact_email: document.getElementById("emailInput").value.trim(),
            social_links: socialLinks,
            updated_at: new Date().toISOString()
        });

        document.getElementById("addSocialLink").addEventListener("click", () => addCustomSocialRow());
        showStatus(status, "Contact details saved online.");
    } catch (error) {
        showStatus(status, `Could not save contact details: ${error.message}`, true);
    }
});

document.getElementById("logoutButton").addEventListener("click", async () => {
    try {
        const { error } = await supabaseClient.auth.signOut();
        if (error) throw error;
        currentUserId = null;
        dashboard.classList.add("hidden");
        loginPanel.classList.remove("hidden");
        showStatus(loginStatus, "Signed out.");
    } catch (error) {
        showStatus(dashboardStatus, `Could not sign out: ${error.message}`, true);
    }
});

document.getElementById("loginForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    showStatus(loginStatus, "Signing in...");
    try {
        requireSupabase();
        const { data, error } = await supabaseClient.auth.signInWithPassword({
            email: document.getElementById("adminEmail").value.trim(),
            password: document.getElementById("adminPassword").value
        });
        if (error) throw error;
        document.getElementById("adminPassword").value = "";
        await requireAdmin(data.session);
    } catch (error) {
        if (!dashboard.classList.contains("hidden")) {
            showStatus(dashboardStatus, `Could not load content: ${error.message}`, true);
        } else {
            showStatus(loginStatus, error.message, true);
        }
    }
});

async function initializeAdmin() {
    if (!supabaseClient) {
        setupWarning.classList.remove("hidden");
        document.getElementById("loginButton").disabled = true;
        return;
    }

    const { data, error } = await supabaseClient.auth.getSession();
    if (error) {
        showStatus(loginStatus, `Could not check sign-in status: ${error.message}`, true);
        return;
    }
    if (data.session) {
        try {
            await requireAdmin(data.session);
        } catch (loadError) {
            showStatus(loginStatus, loadError.message, true);
            if (currentUserId) {
                showStatus(dashboardStatus, `Could not load content: ${loadError.message}`, true);
            }
        }
    }
}

initializeAdmin().catch((error) => {
    console.error("Could not initialize Admin.", error);
    showStatus(loginStatus, `Could not initialize Admin: ${error.message}`, true);
});
