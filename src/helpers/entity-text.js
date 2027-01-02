export function normalize(value) {
  return String(value ?? "").trim();
}

export function lower(value) {
  return normalize(value).toLowerCase();
}

export function entityText(entity) {
  const translationValues = entity?.translation_placeholders && typeof entity.translation_placeholders === "object"
    ? Object.values(entity.translation_placeholders)
    : [];

  return lower(
    [
      entity?.entity_id,
      entity?.unique_id,
      entity?.original_name,
      entity?.name,
      entity?.platform,
      entity?.device_class,
      entity?.translation_key,
      entity?.original_device_class,
      ...translationValues,
    ]
      .filter(Boolean)
      .join(" ")
  );
}

export function canonicalStatText(value) {
  return lower(value).replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
}
