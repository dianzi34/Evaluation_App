#!/usr/bin/env python3
"""
Simple script to view database tables and their structure
"""
import sys
from sqlalchemy import inspect, text
from app.core.database import engine
from app.models import *

def view_tables():
    """View all tables in the database"""
    inspector = inspect(engine)
    tables = inspector.get_table_names()
    
    print("=" * 80)
    print("DATABASE TABLES")
    print("=" * 80)
    print(f"\nTotal tables: {len(tables)}\n")
    
    for table_name in sorted(tables):
        print(f"\n📊 Table: {table_name}")
        print("-" * 80)
        
        # Get columns
        columns = inspector.get_columns(table_name)
        print("\nColumns:")
        for col in columns:
            nullable = "NULL" if col['nullable'] else "NOT NULL"
            default = f" DEFAULT {col['default']}" if col.get('default') else ""
            print(f"  • {col['name']:30} {str(col['type']):30} {nullable}{default}")
        
        # Get primary keys
        pk = inspector.get_primary_keys(table_name)
        if pk:
            print(f"\nPrimary Key: {', '.join(pk)}")
        
        # Get foreign keys
        fks = inspector.get_foreign_keys(table_name)
        if fks:
            print("\nForeign Keys:")
            for fk in fks:
                print(f"  • {fk['constrained_columns']} -> {fk['referred_table']}.{fk['referred_columns']}")
        
        # Get unique constraints
        unique_constraints = inspector.get_unique_constraints(table_name)
        if unique_constraints:
            print("\nUnique Constraints:")
            for uc in unique_constraints:
                print(f"  • {uc['name']}: {uc['column_names']}")
        
        # Get indexes
        indexes = inspector.get_indexes(table_name)
        if indexes:
            print("\nIndexes:")
            for idx in indexes:
                unique = "UNIQUE " if idx['unique'] else ""
                print(f"  • {unique}{idx['name']}: {idx['column_names']}")
        
        print()

def view_table_data(table_name: str, limit: int = 10):
    """View data from a specific table"""
    with engine.connect() as conn:
        result = conn.execute(text(f"SELECT * FROM {table_name} LIMIT {limit}"))
        rows = result.fetchall()
        columns = result.keys()
        
        print(f"\n{'=' * 80}")
        print(f"DATA FROM TABLE: {table_name}")
        print(f"{'=' * 80}\n")
        
        if not rows:
            print("(No data in table)\n")
            return
        
        # Print header
        print(" | ".join(f"{col:20}" for col in columns))
        print("-" * 80)
        
        # Print rows
        for row in rows:
            print(" | ".join(f"{str(val):20}" if val is not None else f"{'NULL':20}" for val in row))
        
        print(f"\n(Showing {len(rows)} row(s))\n")

if __name__ == "__main__":
    if len(sys.argv) > 1:
        # View specific table data
        table_name = sys.argv[1]
        limit = int(sys.argv[2]) if len(sys.argv) > 2 else 10
        view_table_data(table_name, limit)
    else:
        # View all tables structure
        view_tables()
        print("\n" + "=" * 80)
        print("USAGE:")
        print("  python view_tables.py              # View all table structures")
        print("  python view_tables.py users        # View data from 'users' table")
        print("  python view_tables.py posters 5    # View 5 rows from 'posters' table")
        print("=" * 80)

