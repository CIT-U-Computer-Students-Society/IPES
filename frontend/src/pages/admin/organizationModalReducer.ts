import type { OrganizationUnit, PositionType, UnitType } from "@/hooks/organizations/types";

export type OrgModalState =
  | { kind: "idle" }
  | { kind: "createPosition"; name: string; rank: string }
  | { kind: "editPosition"; id: number; name: string; rank: string }
  | { kind: "deletePosition"; id: number }
  | { kind: "createUnitType"; name: string }
  | { kind: "editUnitType"; id: number; name: string }
  | { kind: "deleteUnitType"; id: number }
  | { kind: "createUnit"; name: string; description: string; typeId: string }
  | { kind: "editUnit"; id: number; name: string; description: string; typeId: string }
  | { kind: "deleteUnit"; id: number }
  | {
      kind: "approveJoinRequest";
      id: number;
      unitId: string;
      positionId: string;
      role: "Member" | "Admin";
    }
  | { kind: "rejectJoinRequest"; id: number };

export type OrgModalAction =
  | { type: "CLOSE" }
  | { type: "OPEN_CREATE_POSITION" }
  | { type: "OPEN_EDIT_POSITION"; position: PositionType }
  | { type: "OPEN_DELETE_POSITION"; id: number }
  | { type: "OPEN_CREATE_UNIT_TYPE" }
  | { type: "OPEN_EDIT_UNIT_TYPE"; unitType: UnitType }
  | { type: "OPEN_DELETE_UNIT_TYPE"; id: number }
  | { type: "OPEN_CREATE_UNIT" }
  | { type: "OPEN_EDIT_UNIT"; unit: OrganizationUnit }
  | { type: "OPEN_DELETE_UNIT"; id: number }
  | { type: "OPEN_APPROVE_JOIN_REQUEST"; id: number }
  | { type: "OPEN_REJECT_JOIN_REQUEST"; id: number }
  | { type: "SET_FIELD"; field: string; value: string };

export const initialOrgModalState: OrgModalState = { kind: "idle" };

export function organizationModalReducer(
  state: OrgModalState,
  action: OrgModalAction
): OrgModalState {
  switch (action.type) {
    case "CLOSE":
      return { kind: "idle" };
    case "OPEN_CREATE_POSITION":
      return { kind: "createPosition", name: "", rank: "5" };
    case "OPEN_EDIT_POSITION":
      return {
        kind: "editPosition",
        id: action.position.id,
        name: action.position.name,
        rank: action.position.rank.toString(),
      };
    case "OPEN_DELETE_POSITION":
      return { kind: "deletePosition", id: action.id };
    case "OPEN_CREATE_UNIT_TYPE":
      return { kind: "createUnitType", name: "" };
    case "OPEN_EDIT_UNIT_TYPE":
      return {
        kind: "editUnitType",
        id: action.unitType.id,
        name: action.unitType.name,
      };
    case "OPEN_DELETE_UNIT_TYPE":
      return { kind: "deleteUnitType", id: action.id };
    case "OPEN_CREATE_UNIT":
      return { kind: "createUnit", name: "", description: "", typeId: "" };
    case "OPEN_EDIT_UNIT":
      return {
        kind: "editUnit",
        id: action.unit.id,
        name: action.unit.name,
        description: action.unit.description || "",
        typeId: action.unit.type_id ? action.unit.type_id.toString() : "",
      };
    case "OPEN_DELETE_UNIT":
      return { kind: "deleteUnit", id: action.id };
    case "OPEN_APPROVE_JOIN_REQUEST":
      return {
        kind: "approveJoinRequest",
        id: action.id,
        unitId: "",
        positionId: "",
        role: "Member",
      };
    case "OPEN_REJECT_JOIN_REQUEST":
      return { kind: "rejectJoinRequest", id: action.id };
    case "SET_FIELD":
      if (state.kind === "idle" || !(action.field in state)) {
        return state;
      }
      return { ...state, [action.field]: action.value } as OrgModalState;
    default:
      return state;
  }
}
