"""Static description of the simulated organisation."""

SYSTEMS = {
    "wiki":          {"name": "Internal Wiki",            "sensitivity": 1},
    "jira":          {"name": "Issue Tracker",            "sensitivity": 1},
    "ci":            {"name": "CI/CD Pipeline",           "sensitivity": 2},
    "staging-db":    {"name": "Staging Database",         "sensitivity": 2},
    "sales-share":   {"name": "Sales File Share",         "sensitivity": 2},
    "ticketing":     {"name": "Support Ticketing",        "sensitivity": 2},
    "bi":            {"name": "BI Dashboards",            "sensitivity": 2},
    "git":           {"name": "Source Code (Git)",        "sensitivity": 3},
    "crm":           {"name": "Customer CRM",             "sensitivity": 3},
    "erp":           {"name": "ERP / Accounts",           "sensitivity": 4},
    "finance-share": {"name": "Finance File Share",       "sensitivity": 4},
    "hr-share":      {"name": "HR File Share",            "sensitivity": 4},
    "backup":        {"name": "Backup Server",            "sensitivity": 4},
    "warehouse":     {"name": "Data Warehouse",           "sensitivity": 4},
    "ad":            {"name": "Active Directory",         "sensitivity": 5},
    "prod-db":       {"name": "Production Database",      "sensitivity": 5},
    "firewall":      {"name": "Firewall Console",         "sensitivity": 5},
    "payroll":       {"name": "Payroll System",           "sensitivity": 5},
    "hris":          {"name": "HR Information System",    "sensitivity": 5},
}

# department -> systems, shift and (role, privilege 1-5, headcount)
DEPARTMENTS = {
    "Engineering": {
        "systems": ["git", "ci", "jira", "wiki", "staging-db"], "shift": "day",
        "roles": [("Software Engineer", 2, 8), ("Senior Engineer", 3, 3), ("Engineering Intern", 1, 2)],
    },
    "IT Operations": {
        "systems": ["ad", "prod-db", "backup", "firewall", "git", "wiki"], "shift": "day",
        "roles": [("System Administrator", 5, 3), ("Database Administrator", 5, 2)],
    },
    "Finance": {
        "systems": ["erp", "payroll", "finance-share", "wiki"], "shift": "day",
        "roles": [("Financial Analyst", 3, 5), ("Finance Manager", 4, 1)],
    },
    "HR": {
        "systems": ["hris", "payroll", "hr-share", "wiki"], "shift": "day",
        "roles": [("HR Executive", 3, 4)],
    },
    "Sales": {
        "systems": ["crm", "sales-share", "wiki"], "shift": "day",
        "roles": [("Sales Executive", 2, 7)],
    },
    "Support": {
        "systems": ["ticketing", "crm", "wiki"], "shift": "night",
        "roles": [("Support Agent", 2, 6)],
    },
    "Analytics": {
        "systems": ["warehouse", "bi", "wiki"], "shift": "day",
        "roles": [("Data Analyst", 3, 3)],
    },
}

INTERN_SYSTEMS = ["git", "jira", "wiki"]

SHIFT_START = {"day": 9, "night": 21}

FIRST_NAMES = [
    "Aarav", "Vivaan", "Aditya", "Ishaan", "Kabir", "Rohan", "Arjun", "Karan", "Nikhil", "Rahul",
    "Sneha", "Priya", "Ananya", "Kavya", "Diya", "Meera", "Riya", "Pooja", "Neha", "Ira",
    "Siddharth", "Varun", "Aman", "Dev", "Yash", "Tanvi", "Shreya", "Aisha", "Nisha", "Zoya",
]
LAST_NAMES = [
    "Sharma", "Verma", "Gupta", "Mehta", "Iyer", "Nair", "Reddy", "Kapoor", "Joshi", "Bansal",
    "Malhotra", "Chopra", "Rawat", "Negi", "Bhatt", "Pandey", "Mishra", "Saxena", "Khanna", "Das",
]

HOME_CITIES = ["Dehradun", "Delhi", "Bengaluru", "Pune", "Hyderabad", "Gurugram"]
TRAVEL_CITIES = ["Mumbai", "Chennai", "Kolkata"]
FOREIGN_CITIES = ["Lagos", "Bucharest", "Sao Paulo", "Hanoi", "Minsk"]

APPROVED_AI = ["Copilot (approved)", "Internal GPT (approved)"]
SHADOW_AI = ["FreeChatAI", "PDF-Summariser.io", "AnyGPT Mobile"]
