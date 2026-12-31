import type {
  RecordType,
  ValueStatus,
  JsonValue,
} from "@/lib/types";

import type {
  SemanticExtraction,
  SemanticEvent,
  SemanticObservation,
  SemanticComponent,
} from "./extraction-schema";

import type {
  DateSource,
  RecordComponentType,
  RecordKind,
} from "@/lib/records/component-types";

const recordTypes: RecordType[] = [
  "activity",
  "sleep",
  "meal",
  "recovery",
  "performance",
  "measurement",
  "context",
  "hydration",
  "supplement",
];

const valueStatuses: ValueStatus[] = [
  "measured",
  "estimated",
  "reported",
  "unknown",
];

const dateSources: DateSource[] = [
  "explicit",
  "relative",
  "inferred",
  "unknown",
];

const componentTypes: RecordComponentType[] = [
  "exercise",
  "set",
  "interval",
  "measurement",
  "ingredient",
  "item",
  "phase",
  "note",
  "other",
];

function isObject(
  value: unknown,
): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value)
  );
}

function isJsonValue(value: unknown): value is JsonValue {
  if (
    value === null ||
    typeof value === "string" ||
    typeof value === "boolean"
  ) {
    return true;
  }

  if (typeof value === "number") {
    return Number.isFinite(value);
  }

  if (Array.isArray(value)) {
    return value.every(isJsonValue);
  }

  if (isObject(value)) {
    return Object.values(value).every(isJsonValue);
  }

  return false;
}

function isJsonObject(
  value: unknown,
): value is Record<string, JsonValue> {
  return isObject(value) &&
    Object.values(value).every(isJsonValue);
}

function isConfidence(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 0 &&
    value <= 1
  );
}

function isNullableNumber(
  value: unknown,
): value is number | null {
  return (
    value === null ||
    (
      typeof value === "number" &&
      Number.isFinite(value)
    )
  );
}

function isNullableString(
  value: unknown,
): value is string | null {
  return value === null || typeof value === "string";
}

function isValidDate(value: unknown): value is string {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value)
  ) {
    return false;
  }

  const date = new Date(`${value}T12:00:00.000Z`);

  return (
    !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
  );
}

function validateAttributes(
  value: unknown,
  path: string,
  issues: { path: string; message: string }[],
): void {
  if (!Array.isArray(value)) {
    issues.push({ path, message: "Must be an array." });
    return;
  }

  value.forEach((attribute, index) => {
    const itemPath = `${path}[${index}]`;

    if (!isObject(attribute)) {
      issues.push({
        path: itemPath,
        message: "Attribute must be an object.",
      });
      return;
    }

    if (
      typeof attribute.key !== "string" ||
      !attribute.key.trim()
    ) {
      issues.push({
        path: `${itemPath}.key`,
        message: "Attribute key is required.",
      });
    }

    if (!isJsonValue(attribute.value)) {
      issues.push({
        path: `${itemPath}.value`,
        message: "Attribute value must be valid JSON.",
      });
    }

    if (
      attribute.unit !== undefined &&
      !isNullableString(attribute.unit)
    ) {
      issues.push({
        path: `${itemPath}.unit`,
        message: "Unit must be a string or null.",
      });
    }

    if (!isConfidence(attribute.confidence)) {
      issues.push({
        path: `${itemPath}.confidence`,
        message: "Confidence must be between 0 and 1.",
      });
    }
  });
}

function validateComponents(
  value: unknown,
  path: string,
  issues: { path: string; message: string }[],
): void {
  if (!Array.isArray(value)) {
    issues.push({ path, message: "Components must be an array." });
    return;
  }

  const ids = new Set<string>();

  value.forEach((component, index) => {
    const itemPath = `${path}[${index}]`;

    if (!isObject(component)) {
      issues.push({
        path: itemPath,
        message: "Component must be an object.",
      });
      return;
    }

    if (
      typeof component.component_id !== "string" ||
      !component.component_id.trim()
    ) {
      issues.push({
        path: `${itemPath}.component_id`,
        message: "Component ID is required.",
      });
    } else if (ids.has(component.component_id)) {
      issues.push({
        path: `${itemPath}.component_id`,
        message: "Component IDs must be unique within a record.",
      });
    } else {
      ids.add(component.component_id);
    }

    if (
      component.parent_component_id !== null &&
      typeof component.parent_component_id !== "string"
    ) {
      issues.push({
        path: `${itemPath}.parent_component_id`,
        message: "Parent component ID must be a string or null.",
      });
    }

    if (
      typeof component.component_type !== "string" ||
      !componentTypes.includes(
        component.component_type as RecordComponentType,
      )
    ) {
      issues.push({
        path: `${itemPath}.component_type`,
        message: "Invalid component type.",
      });
    }

    if (
      component.name !== null &&
      typeof component.name !== "string"
    ) {
      issues.push({
        path: `${itemPath}.name`,
        message: "Component name must be a string or null.",
      });
    }

    if (
      !Number.isInteger(component.position) ||
      (component.position as number) < 0
    ) {
      issues.push({
        path: `${itemPath}.position`,
        message: "Position must be a non-negative integer.",
      });
    }

    if (!isJsonObject(component.data)) {
      issues.push({
        path: `${itemPath}.data`,
        message: "Component data must be a JSON object.",
      });
    }

    if (!isNullableString(component.source_excerpt)) {
      issues.push({
        path: `${itemPath}.source_excerpt`,
        message: "Source excerpt must be a string or null.",
      });
    }

    if (
      typeof component.value_status !== "string" ||
      !valueStatuses.includes(component.value_status as ValueStatus)
    ) {
      issues.push({
        path: `${itemPath}.value_status`,
        message: "Invalid value status.",
      });
    }

    if (
      component.confidence !== null &&
      !isConfidence(component.confidence)
    ) {
      issues.push({
        path: `${itemPath}.confidence`,
        message: "Confidence must be between 0 and 1 or null.",
      });
    }
  });

  for (const [index, component] of value.entries()) {
    if (!isObject(component)) continue;

    const parentId = component.parent_component_id;

    if (typeof parentId === "string" && !ids.has(parentId)) {
      issues.push({
        path: `${path}[${index}].parent_component_id`,
        message: "Parent component does not exist in this record.",
      });
    }

    if (
      typeof parentId === "string" &&
      parentId === component.component_id
    ) {
      issues.push({
        path: `${path}[${index}].parent_component_id`,
        message: "A component cannot be its own parent.",
      });
    }
  }
}

function validateRecord(
  value: unknown,
  kind: RecordKind,
  path: string,
  issues: { path: string; message: string }[],
): void {
  if (!isObject(value)) {
    issues.push({ path, message: "Record must be an object." });
    return;
  }

  if (value.record_kind !== kind) {
    issues.push({
      path: `${path}.record_kind`,
      message: `Record kind must be "${kind}".`,
    });
  }

  const idField =
    kind === "event" ? "event_id" : "observation_id";

  if (
    typeof value[idField] !== "string" ||
    !value[idField].trim()
  ) {
    issues.push({
      path: `${path}.${idField}`,
      message: "Record ID is required.",
    });
  }

  if (
    typeof value.record_type !== "string" ||
    !recordTypes.includes(value.record_type as RecordType)
  ) {
    issues.push({
      path: `${path}.record_type`,
      message: "Invalid record type.",
    });
  }

  if (
    typeof value.category !== "string" ||
    !value.category.trim()
  ) {
    issues.push({
      path: `${path}.category`,
      message: "Category is required.",
    });
  }

  if (!isNullableString(value.subcategory)) {
    issues.push({
      path: `${path}.subcategory`,
      message: "Subcategory must be a string or null.",
    });
  }

  if (
    typeof value.title !== "string" ||
    !value.title.trim()
  ) {
    issues.push({
      path: `${path}.title`,
      message: "Title is required.",
    });
  }

  if (
    value.occurred_on !== null &&
    !isValidDate(value.occurred_on)
  ) {
    issues.push({
      path: `${path}.occurred_on`,
      message: "Occurrence date must be a valid YYYY-MM-DD date or null.",
    });
  }

  if (
    typeof value.date_source !== "string" ||
    !dateSources.includes(value.date_source as DateSource)
  ) {
    issues.push({
      path: `${path}.date_source`,
      message: "Invalid date source.",
    });
  }

  if (!isNullableNumber(value.numeric_value)) {
    issues.push({
      path: `${path}.numeric_value`,
      message: "Numeric value must be finite or null.",
    });
  }

  if (!isNullableString(value.numeric_unit)) {
    issues.push({
      path: `${path}.numeric_unit`,
      message: "Numeric unit must be a string or null.",
    });
  }

  if (
    typeof value.numeric_value === "number" &&
    (
      typeof value.numeric_unit !== "string" ||
      !value.numeric_unit.trim()
    )
  ) {
    issues.push({
      path: `${path}.numeric_unit`,
      message: "A numeric value requires a unit.",
    });
  }

  if (
    typeof value.value_status !== "string" ||
    !valueStatuses.includes(value.value_status as ValueStatus)
  ) {
    issues.push({
      path: `${path}.value_status`,
      message: "Invalid value status.",
    });
  }

  if (!isConfidence(value.confidence)) {
    issues.push({
      path: `${path}.confidence`,
      message: "Confidence must be between 0 and 1.",
    });
  }

  if (!isNullableString(value.source_excerpt)) {
    issues.push({
      path: `${path}.source_excerpt`,
      message: "Source excerpt must be a string or null.",
    });
  }

  validateAttributes(
    value.attributes,
    `${path}.attributes`,
    issues,
  );

  if (!Array.isArray(value.warnings)) {
    issues.push({
      path: `${path}.warnings`,
      message: "Warnings must be an array.",
    });
  } else if (
    value.warnings.some((warning) => typeof warning !== "string")
  ) {
    issues.push({
      path: `${path}.warnings`,
      message: "Every warning must be a string.",
    });
  }

  if (kind === "event") {
    validateComponents(
      value.components,
      `${path}.components`,
      issues,
    );
  } else if ("components" in value) {
    issues.push({
      path: `${path}.components`,
      message: "Observations cannot own event components.",
    });
  }
}

export function validateSemanticExtraction(
  input: unknown,
): {
  valid: boolean;
  issues: { path: string; message: string }[];
} {
  const issues: { path: string; message: string }[] = [];

  if (!isObject(input)) {
    return {
      valid: false,
      issues: [{ path: "$", message: "Extraction must be an object." }],
    };
  }

  if (!Array.isArray(input.events)) {
    issues.push({ path: "events", message: "Events must be an array." });
  } else {
    input.events.forEach((event, index) => {
      validateRecord(
        event,
        "event",
        `events[${index}]`,
        issues,
      );
    });
  }

  if (!Array.isArray(input.observations)) {
    issues.push({
      path: "observations",
      message: "Observations must be an array.",
    });
  } else {
    input.observations.forEach((observation, index) => {
      validateRecord(
        observation,
        "observation",
        `observations[${index}]`,
        issues,
      );
    });
  }

  const ids = new Set<string>();

  for (const [index, event] of (input.events as unknown[]).entries()) {
    if (isObject(event) && typeof event.event_id === "string") {
      if (ids.has(event.event_id)) {
        issues.push({
          path: `events[${index}].event_id`,
          message: "Record IDs must be unique across the extraction.",
        });
      }
      ids.add(event.event_id);
    }
  }

  for (const [index, observation] of (
    input.observations as unknown[]
  ).entries()) {
    if (
      isObject(observation) &&
      typeof observation.observation_id === "string"
    ) {
      if (ids.has(observation.observation_id)) {
        issues.push({
          path: `observations[${index}].observation_id`,
          message: "Record IDs must be unique across the extraction.",
        });
      }
      ids.add(observation.observation_id);
    }
  }

  if (!Array.isArray(input.relationships)) {
    issues.push({
      path: "relationships",
      message: "Relationships must be an array.",
    });
  } else {
    input.relationships.forEach((relationship, index) => {
      const path = `relationships[${index}]`;

      if (!isObject(relationship)) {
        issues.push({ path, message: "Relationship must be an object." });
        return;
      }

      if (
        typeof relationship.source_id !== "string" ||
        !ids.has(relationship.source_id)
      ) {
        issues.push({
          path: `${path}.source_id`,
          message: "Source record does not exist.",
        });
      }

      if (
        typeof relationship.target_id !== "string" ||
        !ids.has(relationship.target_id)
      ) {
        issues.push({
          path: `${path}.target_id`,
          message: "Target record does not exist.",
        });
      }

      if (
        relationship.source_id === relationship.target_id
      ) {
        issues.push({
          path,
          message: "A record cannot be related to itself.",
        });
      }

      if (
        typeof relationship.relationship !== "string" ||
        !relationship.relationship.trim()
      ) {
        issues.push({
          path: `${path}.relationship`,
          message: "Relationship name is required.",
        });
      }

      if (!isConfidence(relationship.confidence)) {
        issues.push({
          path: `${path}.confidence`,
          message: "Relationship confidence must be between 0 and 1.",
        });
      }
    });
  }

  if (!Array.isArray(input.unresolved)) {
    issues.push({
      path: "unresolved",
      message: "Unresolved items must be an array.",
    });
  } else {
    input.unresolved.forEach((item, index) => {
      const path = `unresolved[${index}]`;

      if (!isObject(item)) {
        issues.push({ path, message: "Unresolved item must be an object." });
        return;
      }

      if (
        typeof item.text !== "string" ||
        !item.text.trim()
      ) {
        issues.push({
          path: `${path}.text`,
          message: "Original unresolved text is required.",
        });
      }

      if (
        typeof item.reason !== "string" ||
        !item.reason.trim()
      ) {
        issues.push({
          path: `${path}.reason`,
          message: "Unresolved reason is required.",
        });
      }

      if (
        !Array.isArray(item.related_record_ids) ||
        item.related_record_ids.some(
          (id) => typeof id !== "string" || !ids.has(id),
        )
      ) {
        issues.push({
          path: `${path}.related_record_ids`,
          message: "Related record IDs must refer to extracted records.",
        });
      }
    });
  }

  if (!isConfidence(input.overall_confidence)) {
    issues.push({
      path: "overall_confidence",
      message: "Overall confidence must be between 0 and 1.",
    });
  }

  return {
    valid: issues.length === 0,
    issues,
  };
}

export function assertSemanticExtraction(
  input: unknown,
): asserts input is SemanticExtraction {
  const result = validateSemanticExtraction(input);

  if (!result.valid) {
    throw new Error(
      `Invalid semantic extraction: ${result.issues
        .map((issue) => `${issue.path}: ${issue.message}`)
        .join("; ")}`,
    );
  }
}