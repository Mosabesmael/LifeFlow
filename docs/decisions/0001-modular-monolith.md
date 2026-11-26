# ADR 0001 · Modular monolith

Status: Accepted

Use four projects for Domain, Application, Infrastructure and API. Favor explicit use cases and EF Core behind application interfaces that own a real boundary. One deployment and one SQL Server database simplify transactions, migration and local development.
