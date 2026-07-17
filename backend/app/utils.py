from datetime import datetime
from .models import PriorityLevel, ImpactLevel, UrgencyLevel


def calculate_priority(impact: ImpactLevel, urgency: UrgencyLevel) -> PriorityLevel:
    r"""
    Calculate priority based on Impact and Urgency matrix:

    Impact\Urgency  High  Medium  Low
    High            P1    P1      P2
    Medium          P1    P2      P3
    Low             P2    P3      P4
    """
    priority_matrix = {
        (ImpactLevel.HIGH, UrgencyLevel.HIGH): PriorityLevel.P1,
        (ImpactLevel.HIGH, UrgencyLevel.MEDIUM): PriorityLevel.P1,
        (ImpactLevel.HIGH, UrgencyLevel.LOW): PriorityLevel.P2,
        (ImpactLevel.MEDIUM, UrgencyLevel.HIGH): PriorityLevel.P1,
        (ImpactLevel.MEDIUM, UrgencyLevel.MEDIUM): PriorityLevel.P2,
        (ImpactLevel.MEDIUM, UrgencyLevel.LOW): PriorityLevel.P3,
        (ImpactLevel.LOW, UrgencyLevel.HIGH): PriorityLevel.P2,
        (ImpactLevel.LOW, UrgencyLevel.MEDIUM): PriorityLevel.P3,
        (ImpactLevel.LOW, UrgencyLevel.LOW): PriorityLevel.P4,
    }
    return priority_matrix.get((impact, urgency), PriorityLevel.P3)


def generate_task_number(last_number: str) -> str:
    """
    Generate next task number.
    Format: TSK000001, TSK000002, etc.
    """
    if not last_number:
        return "TSK000001"

    # Extract number from TSK000001
    number = int(last_number.replace("TSK", ""))
    next_number = number + 1

    # Format with leading zeros
    return f"TSK{str(next_number).zfill(6)}"
